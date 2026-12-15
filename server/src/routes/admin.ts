import { Router } from 'express';
import { z } from 'zod';
import type { Ctx } from '../context';
import { newId, notify, now, refreshRating, setPlots } from '../context';
import { requireRole } from '../auth';
import { AppError, badRequest, conflict, forbidden, h, notFound } from '../errors';
import { bilingual, body, id, params, text } from '../validate';

/** Wa'ab team endpoints. Every route here requires the admin role, checked on the server. */
export function adminRoutes(ctx: Ctx) {
  const r = Router();
  const { repo } = ctx;
  r.use(requireRole('admin'));

  r.post('/spaces/:id/review', params(['id']), body(z.object({ approve: z.boolean(), note: text(500).optional() })), h(async (req, res) => {
    const s = await repo.get('spaces', req.params.id);
    if (!s) throw notFound('Space');
    if (!req.body.approve && !req.body.note) throw badRequest('A note is required when sending a listing back', ['note']);
    s.status = req.body.approve ? 'published' : 'rejected';
    s.reviewNote = req.body.approve ? undefined : req.body.note;
    await repo.put('spaces', s);
    ctx.cache.publicData = null;
    await notify(ctx, s.ownerId, req.body.approve ? 'تم نشر مساحتك · Your space is live' : 'مساحتك تحتاج تعديلات · Your space needs changes', req.body.note || `${s.name.ar} / ${s.name.en}`);
    req.log.info({ space: s.id, approve: req.body.approve, by: req.user!.id }, 'listing reviewed');
    res.json({ ok: true });
  }));

  r.patch('/users/:id', params(['id']), body(z.object({ verified: z.boolean().optional(), suspended: z.boolean().optional() })), h(async (req, res) => {
    const u = await repo.get('users', req.params.id);
    if (!u) throw notFound('User');
    if (req.body.suspended !== undefined && (u.role === 'admin' || u.id === req.user!.id)) throw forbidden();
    Object.assign(u, req.body);
    await repo.put('users', u);
    req.log.info({ target: u.id, change: req.body, by: req.user!.id }, 'user updated');
    res.json({ ok: true });
  }));

  r.post('/payments/:id/refund', params(['id']), h(async (req, res) => {
    const pay = await repo.get('payments', req.params.id);
    if (!pay) throw notFound('Payment');
    if (pay.status !== 'paid') throw conflict('Payment already refunded');
    if (pay.provider === 'stripe') {
      // Money goes back first; only then do we mark it refunded.
      if (!ctx.payments || !pay.ref) throw new AppError(503, 'disabled', 'Card refunds are unavailable right now');
      await ctx.payments.refund(pay.ref);
    }
    await repo.tx(async () => {
      const p = await repo.get('payments', req.params.id);
      if (!p) throw notFound('Payment');
      if (p.status !== 'paid') throw conflict('Payment already refunded');
      p.status = 'refunded';
      await repo.put('payments', p);
      const b = await repo.get('bookings', p.bookingId);
      if (b) { b.status = 'cancelled'; await repo.put('bookings', b); await setPlots(ctx, b, 'available'); await notify(ctx, b.growerId, `تم استرداد ${b.id} · Refund issued`, `${p.amount} AED`); }
    });
    req.log.info({ payment: req.params.id, by: req.user!.id, provider: pay.provider ?? 'demo' }, 'refund issued');
    res.json({ ok: true });
  }));

  r.post('/complaints/:id/resolve', params(['id']), h(async (req, res) => {
    const c = await repo.get('complaints', req.params.id);
    if (!c) throw notFound('Complaint');
    c.status = 'resolved';
    await repo.put('complaints', c);
    res.json({ ok: true });
  }));

  r.post('/notices', body(z.object({ to: z.union([z.enum(['all', 'grower', 'owner']), id]), title: text(120, 1), body: text(1000) })), h(async (req, res) => {
    const { to, title, body: msg } = req.body;
    if (!['all', 'grower', 'owner'].includes(to) && !await repo.get('users', to)) throw notFound('User');
    await notify(ctx, to, title, msg);
    res.status(201).json({ ok: true });
  }));

  r.post('/advisors', body(z.object({ name: bilingual(80), specialty: bilingual(80, 0), years: z.number().int().min(0).max(60) })), h(async (req, res) => {
    await repo.put('advisors', { id: newId('a'), ...req.body, available: true, hue: Math.floor(Math.random() * 360) });
    ctx.cache.publicData = null;
    res.status(201).json({ ok: true });
  }));
  r.patch('/advisors/:id/toggle', params(['id']), h(async (req, res) => {
    const a = await repo.get('advisors', req.params.id);
    if (!a) throw notFound('Specialist');
    a.available = !a.available;
    await repo.put('advisors', a);
    ctx.cache.publicData = null;
    res.json({ ok: true });
  }));

  r.post('/articles', body(z.object({
    title: bilingual(140), body: bilingual(8000, 0), tag: z.enum(['season', 'water', 'soil', 'pests', 'harvest']), minutes: z.number().int().min(1).max(60),
  })), h(async (req, res) => {
    await repo.put('articles', { id: newId('ar'), ...req.body, created: now() } as never);
    ctx.cache.publicData = null;
    res.status(201).json({ ok: true });
  }));
  r.delete('/articles/:id', params(['id']), h(async (req, res) => {
    await repo.del('articles', req.params.id);
    ctx.cache.publicData = null;
    res.json({ ok: true });
  }));

  r.post('/questions/:id/answer', params(['id']), body(z.object({ answer: text(2000, 1) })), h(async (req, res) => {
    const q = await repo.get('questions', req.params.id);
    if (!q) throw notFound('Question');
    q.answer = req.body.answer;
    await repo.put('questions', q);
    await notify(ctx, q.growerId, 'وصلك رد من المختص · A specialist replied', req.body.answer.slice(0, 80));
    res.json({ ok: true });
  }));

  /** Moderation: hide an abusive or fake review (or restore it). The rating is recalculated. */
  r.patch('/reviews/:id', params(['id']), body(z.object({ hidden: z.boolean() })), h(async (req, res) => {
    await repo.tx(async () => {
      const rv = await repo.get('reviews', req.params.id);
      if (!rv) throw notFound('Review');
      await repo.put('reviews', { ...rv, hidden: req.body.hidden });
      await refreshRating(ctx, rv.about, rv.toId);
    });
    req.log.info({ review: req.params.id, hidden: req.body.hidden }, 'review moderated');
    res.json({ ok: true });
  }));

  return r;
}
