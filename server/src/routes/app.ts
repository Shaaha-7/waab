import { Router, type Request } from 'express';
import { z } from 'zod';
import type { Booking, Review, Space } from '../../../src/types';
import { REVIEWABLE } from '../../../src/shared/ratings';
import { COMMISSION, makePlots } from '../../../src/shared/seed';
import type { Ctx } from '../context';
import { sentryEnvironment } from '../sentry';
import { bootstrap, newId, notify, now, refreshRating, setPlots } from '../context';
import { requireAuth, requireRole } from '../auth';
import { AppError, badRequest, conflict, forbidden, h, notFound } from '../errors';
import { applyVerifiedPayment } from '../payments';
import { bilingual, body, id, imageDataUrl, isoDate, params, text } from '../validate';

const EMIRATES = ['abudhabi', 'dubai', 'sharjah', 'ajman', 'uaq', 'rak', 'fujairah'] as const;
const FACILITIES = ['water', 'electricity', 'soil', 'greenhouse', 'tools', 'shade', 'irrigation', 'parking'] as const;

const spaceSchema = z.object({
  name: bilingual(80),
  description: bilingual(2000, 0),
  emirate: z.enum(EMIRATES),
  city: bilingual(80),
  lat: z.number().min(22.5).max(26.5),
  lng: z.number().min(51).max(56.6),
  totalArea: z.number().int().min(10).max(1_000_000),
  cols: z.number().int().min(1).max(8),
  rows: z.number().int().min(1).max(5),
  price: z.number().int().min(1).max(100_000),
  off: z.array(z.number().int().min(0).max(39)).max(39).default([]),
  facilities: z.array(z.enum(FACILITIES)).min(1).max(8).transform((a) => [...new Set(a)]),
  photos: z.array(imageDataUrl(400_000)).max(6).default([]),
});

/** Load a booking and enforce that the caller is the given party. */
async function ownBooking(ctx: Ctx, req: Request, party: 'grower' | 'owner'): Promise<Booking> {
  const b = await ctx.repo.get('bookings', req.params.id);
  if (!b) throw notFound('Booking');
  if ((party === 'grower' ? b.growerId : b.ownerId) !== req.user!.id) throw forbidden();
  return b;
}
const expect = (b: Booking, ...states: Booking['status'][]) => {
  if (!states.includes(b.status)) throw conflict(`Booking is ${b.status}`);
};

export function appRoutes(ctx: Ctx) {
  const r = Router();
  const { repo } = ctx;

  r.get('/bootstrap', h(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.json({ db: await bootstrap(ctx, req.user), me: req.user ?? null, flags: [...ctx.flags, ...(ctx.cfg.SEED_DEMO ? ['demo'] : [])],
      // Browser error tracking: the DSN is public by design (it only allows sending events).
      monitoring: ctx.cfg.SENTRY_DSN ? { dsn: ctx.cfg.SENTRY_DSN, environment: sentryEnvironment(ctx.cfg) } : null });
  }));

  /* ---------- grower: bookings ---------- */
  r.post('/bookings', requireRole('grower'), body(z.object({
    spaceId: id,
    plotIds: z.array(z.string().regex(/^p\d{1,2}$/)).min(1).max(20).transform((a) => [...new Set(a)]),
    months: z.number().int().min(1).max(12),
    start: isoDate,
  })), h(async (req, res) => {
    const { spaceId, plotIds, months, start } = req.body;
    const today = new Date().toISOString().slice(0, 10);
    const max = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);
    if (start < today || start > max) throw badRequest('Start date must be within the next year', ['start']);

    const booking = await repo.tx(async () => {
      const s = await repo.get('spaces', spaceId);
      if (!s || s.status !== 'published') throw notFound('Space');
      const chosen = s.plots.filter((p) => plotIds.includes(p.id));
      if (chosen.length !== plotIds.length) throw badRequest('Unknown plot', ['plotIds']);
      if (chosen.some((p) => p.status !== 'available')) throw conflict('One of these plots was just taken. Please pick another.');
      const monthly = chosen.reduce((a, p) => a + p.price, 0);
      const b: Booking = { id: `WB-${await repo.nextSeq('booking', 1021)}`, spaceId, plotIds, growerId: req.user!.id, ownerId: s.ownerId, months, start, monthly, total: monthly * months, status: 'requested', created: now(), logs: [] };
      chosen.forEach((p) => { p.status = 'reserved'; });
      await repo.put('spaces', s);
      await repo.put('bookings', b);
      await notify(ctx, s.ownerId, `طلب حجز جديد ${b.id} · New booking request`, `${req.user!.name} · ${s.name.ar} / ${s.name.en}`);
      return b;
    });
    ctx.cache.publicData = null;
    req.log.info({ booking: booking.id }, 'booking requested');
    res.status(201).json({ booking });
  }));

  r.post('/bookings/:id/cancel', requireRole('grower'), params(['id']), h(async (req, res) => {
    await repo.tx(async () => {
      const b = await ownBooking(ctx, req, 'grower');
      expect(b, 'requested', 'approved');
      b.status = 'cancelled';
      await repo.put('bookings', b);
      await setPlots(ctx, b, 'available');
    });
    res.json({ ok: true });
  }));

  r.post('/bookings/:id/sign', requireRole('grower'), params(['id']), body(z.object({ signature: imageDataUrl(200_000, ['png']) })), h(async (req, res) => {
    const b = await ownBooking(ctx, req, 'grower');
    expect(b, 'approved');
    Object.assign(b, { status: 'signed', signature: req.body.signature, signedAt: now() });
    await repo.put('bookings', b);
    req.log.info({ booking: b.id }, 'contract signed');
    res.json({ ok: true });
  }));

  /*
   * Payment. With Stripe configured: returns a Stripe Checkout URL, and the
   * booking becomes active only once Stripe confirms the payment (webhook, or
   * the confirm call below which asks Stripe directly). Without Stripe: the
   * demo checkout records the payment immediately.
   */
  r.post('/bookings/:id/pay', requireRole('grower'), params(['id']), body(z.object({ method: z.enum(['card', 'applepay', 'bank']).optional() })), h(async (req, res) => {
    if (!ctx.flags.has('payments')) throw new AppError(503, 'disabled', 'Payments are temporarily unavailable');
    if (ctx.payments) {
      const b = await ownBooking(ctx, req, 'grower');
      expect(b, 'signed');
      const s = await repo.get('spaces', b.spaceId);
      // Send the grower back to the page they paid from: the app's configured address
      // (in dev the API sits behind Vite on another port), otherwise this server.
      const self = `${req.protocol}://${req.get('host')}`;
      const origin = req.get('origin') === ctx.cfg.APP_ORIGIN ? ctx.cfg.APP_ORIGIN : self;
      const session = await ctx.payments.checkout(b, { origin, title: s ? `Wa'ab · ${s.name.en}` : "Wa'ab plot rental", email: req.user!.email });
      req.log.info({ booking: b.id, session: session.id }, 'checkout started');
      return res.json({ checkoutUrl: session.url });
    }
    if (!req.body.method) throw badRequest('Choose a payment method', ['method']);
    await repo.tx(async () => {
      const b = await ownBooking(ctx, req, 'grower');
      expect(b, 'signed');
      b.status = 'active'; b.paidAt = now();
      await repo.put('bookings', b);
      await setPlots(ctx, b, 'rented');
      await repo.put('payments', { id: newId('TX-'), bookingId: b.id, amount: b.total, fee: Math.round(b.total * COMMISSION), method: req.body.method, date: now(), status: 'paid', provider: 'demo' });
      await notify(ctx, b.ownerId, `دفعة مستلمة ${b.id} · Payment received`, `${b.total} AED`);
    });
    req.log.info({ booking: req.params.id }, 'demo payment recorded');
    res.json({ ok: true });
  }));

  /** Back from Stripe: ask Stripe (not the browser) whether it was paid, then activate. Safe to repeat. */
  r.post('/bookings/:id/pay/confirm', requireRole('grower'), params(['id']), body(z.object({ sessionId: z.string().regex(/^cs_(test|live)_\w{10,200}$/) })), h(async (req, res) => {
    if (!ctx.payments) throw new AppError(404, 'not_found', 'Not found');
    await ownBooking(ctx, req, 'grower');
    const v = await ctx.payments.verify(req.body.sessionId);
    if (!v.paid) return res.json({ status: 'pending' });
    const r_ = await applyVerifiedPayment(ctx, v, req.params.id);
    res.json({ status: r_.booking.status });
  }));

  r.patch('/bookings/:id/crop', requireRole('grower'), params(['id']), body(z.object({ crop: text(80) })), h(async (req, res) => {
    const b = await ownBooking(ctx, req, 'grower');
    expect(b, 'active');
    b.crop = req.body.crop;
    await repo.put('bookings', b);
    res.json({ ok: true });
  }));

  r.post('/bookings/:id/logs', requireRole('grower'), params(['id']), body(z.object({
    stage: z.enum(['prep', 'sowing', 'sprouting', 'growing', 'flowering', 'harvest']), note: text(500, 1),
  })), h(async (req, res) => {
    const b = await ownBooking(ctx, req, 'grower');
    expect(b, 'active');
    if (b.logs.length >= 500) throw conflict('Journal is full');
    b.logs.push({ id: newId('l'), date: now(), ...req.body });
    await repo.put('bookings', b);
    res.status(201).json({ ok: true });
  }));

  /* ---------- owner ---------- */
  r.post('/bookings/:id/decision', requireRole('owner'), params(['id']), body(z.object({ approve: z.boolean() })), h(async (req, res) => {
    await repo.tx(async () => {
      const b = await ownBooking(ctx, req, 'owner');
      expect(b, 'requested');
      b.status = req.body.approve ? 'approved' : 'rejected';
      if (req.body.approve) b.approvedAt = now();
      await repo.put('bookings', b);
      if (!req.body.approve) await setPlots(ctx, b, 'available');
      await notify(ctx, b.growerId,
        req.body.approve ? `تم قبول طلبك ${b.id} · Request approved` : `تم رفض طلبك ${b.id} · Request declined`,
        req.body.approve ? 'وقّع العقد لتأكيد الحجز · Sign the contract to confirm.' : 'جرّب قطعة أخرى · Try another plot.');
    });
    res.json({ ok: true });
  }));

  const saveSpace = async (req: Request, existing?: Space) => {
    const d = req.body as z.infer<typeof spaceSchema>;
    if (d.off.some((i) => i >= d.cols * d.rows) || d.off.length >= d.cols * d.rows) throw badRequest('Invalid plot layout', ['off']);
    const plotArea = Math.floor(d.totalArea / (d.cols * d.rows));
    if (plotArea < 1) throw badRequest('Area too small for this many plots', ['totalArea']);
    const plots = makePlots(d.cols, d.rows, plotArea, d.price, d.off).map((p) => ({ ...p, status: existing?.plots.find((o) => o.id === p.id)?.status ?? 'available' as const }));
    // keep plots that are reserved/rented even if the owner tries to remove them
    const locked = existing?.plots.filter((p) => p.status !== 'available' && !plots.some((n) => n.id === p.id)) ?? [];
    if (locked.length) throw conflict('Rented or reserved plots cannot be removed');
    const space: Space = {
      id: existing?.id ?? newId('s-'), ownerId: req.user!.id, name: d.name, description: d.description, emirate: d.emirate, city: d.city,
      lat: d.lat, lng: d.lng, totalArea: d.totalArea, cols: d.cols, rows: d.rows, plots, facilities: d.facilities, photos: d.photos,
      seed: existing?.seed ?? Math.floor(Math.random() * 999), status: 'pending', rating: existing?.rating ?? 0, created: existing?.created ?? now(),
    };
    await repo.put('spaces', space);
    ctx.cache.publicData = null;
    await notify(ctx, 'admin', 'مساحة بانتظار التحقق · Listing to verify', `${space.name.ar} / ${space.name.en}`);
    return space;
  };

  r.post('/spaces', requireRole('owner'), body(spaceSchema), h(async (req, res) => {
    const space = await repo.tx(() => saveSpace(req));
    res.status(201).json({ space });
  }));
  r.put('/spaces/:id', requireRole('owner'), params(['id']), body(spaceSchema), h(async (req, res) => {
    const space = await repo.tx(async () => {
      const existing = await repo.get('spaces', req.params.id);
      if (!existing) throw notFound('Space');
      if (existing.ownerId !== req.user!.id) throw forbidden();
      return saveSpace(req, existing);
    });
    res.json({ space });
  }));

  /* ---------- ratings & reviews ---------- */
  // The grower rates the space; the owner rates the grower. Once per booking each,
  // and only after the rental has been paid and started.
  r.post('/bookings/:id/review', requireRole('grower', 'owner'), params(['id']), body(z.object({
    stars: z.number().int().min(1).max(5),
    comment: text(600, 0).default(''),
  })), h(async (req, res) => {
    const review = await repo.tx(async () => {
      const b = await repo.get('bookings', req.params.id);
      if (!b) throw notFound('Booking');
      const me = req.user!;
      const about: Review['about'] = me.role === 'grower' ? 'space' : 'grower';
      if ((about === 'space' ? b.growerId : b.ownerId) !== me.id) throw forbidden();
      if (!REVIEWABLE.includes(b.status)) throw conflict('You can review once the rental has started');
      if ((await repo.list('reviews', 'booking_id = ? AND about = ?', b.id, about)).length) throw conflict('Already reviewed');
      const rv: Review = {
        id: newId('r'), bookingId: b.id, spaceId: b.spaceId, fromId: me.id, about,
        toId: about === 'space' ? b.spaceId : b.growerId,
        stars: req.body.stars, comment: req.body.comment, date: now(),
      };
      await repo.put('reviews', rv);
      await refreshRating(ctx, about, rv.toId);
      await notify(ctx, about === 'space' ? b.ownerId : b.growerId, `تقييم جديد ${'★'.repeat(rv.stars)} · New review`, rv.comment.slice(0, 80) || b.id);
      return rv;
    });
    res.status(201).json({ review });
  }));

  /* ---------- any signed-in user ---------- */
  r.post('/complaints', requireAuth, body(z.object({ subject: text(120, 2), body: text(2000), bookingId: id.optional() })), h(async (req, res) => {
    const { subject, body: text_, bookingId } = req.body;
    if (bookingId) {
      const b = await repo.get('bookings', bookingId);
      if (!b || (b.growerId !== req.user!.id && b.ownerId !== req.user!.id)) throw forbidden();
    }
    await repo.put('complaints', { id: `C-${await repo.nextSeq('complaint', 302)}`, fromId: req.user!.id, subject, body: text_, bookingId, status: 'open', date: now() });
    await notify(ctx, 'admin', `شكوى جديدة · New complaint`, subject);
    res.status(201).json({ ok: true });
  }));

  r.post('/questions', requireRole('grower'), body(z.object({ advisorId: id, text: text(1000, 3) })), h(async (req, res) => {
    if (!ctx.flags.has('guidance')) throw new AppError(503, 'disabled', 'Guidance is temporarily unavailable');
    const a = await repo.get('advisors', req.body.advisorId);
    if (!a || !a.available) throw notFound('Specialist');
    await repo.put('questions', { id: newId('q'), growerId: req.user!.id, advisorId: a.id, text: req.body.text, date: now() });
    res.status(201).json({ ok: true });
  }));

  r.post('/notices/read', requireAuth, h(async (req, res) => {
    const me = req.user!;
    await repo.tx(async () => {
      for (const n of await repo.list('notices', 'target IN (?, ?, ?)', 'all', me.role, me.id)) {
        if (!n.readBy.includes(me.id)) { n.readBy.push(me.id); await repo.put('notices', n); }
      }
    });
    res.json({ ok: true });
  }));

  return r;
}
