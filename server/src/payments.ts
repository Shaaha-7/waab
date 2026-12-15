import Stripe from 'stripe';
import type { Booking, Payment } from '../../src/types';
import { COMMISSION } from '../../src/shared/seed';
import type { Config } from './config';
import { notify, now, newId, setPlots, type Ctx } from './context';
import { AppError, conflict } from './errors';

/** What the API needs from a card processor. Stripe in production, a fake in tests. */
export interface PaymentProvider {
  name: 'stripe';
  /** Create a hosted checkout page for this booking; returns its URL. */
  checkout(b: Booking, opts: { origin: string; title: string; email?: string }): Promise<{ id: string; url: string }>;
  /** Ask the provider (never the browser) whether a checkout was paid. */
  verify(sessionId: string): Promise<VerifiedPayment>;
  /** Check a webhook's signature and return the event; throws if forged. */
  webhookEvent(raw: Buffer, signature: string): { type: string; sessionId?: string };
  refund(ref: string): Promise<void>;
}

export interface VerifiedPayment {
  paid: boolean;
  bookingId?: string;
  amount: number; // AED
  currency: string;
  ref?: string; // payment intent id
  method: Payment['method'];
}

export function stripeProvider(cfg: Config): PaymentProvider | null {
  if (!cfg.STRIPE_SECRET_KEY) return null;
  const stripe = new Stripe(cfg.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 15_000 });
  return {
    name: 'stripe',
    async checkout(b, { origin, title, email }) {
      const s = await stripe.checkout.sessions.create({
        mode: 'payment',
        currency: 'aed',
        // Charge in AED only: no automatic conversion to the payer's local currency,
        // so the amount we verify, the 10% commission and refunds are all in AED.
        adaptive_pricing: { enabled: false },
        line_items: [{ quantity: 1, price_data: { currency: 'aed', unit_amount: Math.round(b.total * 100), product_data: { name: title, description: `${b.id} · ${b.months} month(s) from ${b.start}` } } }],
        customer_email: email || undefined,
        client_reference_id: b.id,
        metadata: { bookingId: b.id },
        payment_intent_data: { metadata: { bookingId: b.id } },
        success_url: `${origin}/?checkout=success&booking=${b.id}&session_id={CHECKOUT_SESSION_ID}#/grow/contracts`,
        cancel_url: `${origin}/?checkout=cancelled#/grow/contracts`,
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour
      }, { idempotencyKey: `checkout-${b.id}-${b.signedAt ?? ''}-${Math.floor(Date.now() / 60_000)}` });
      if (!s.url) throw new AppError(502, 'generic', 'Payment provider did not return a checkout page');
      return { id: s.id, url: s.url };
    },
    async verify(sessionId) {
      const s = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.payment_method'] });
      const pi = typeof s.payment_intent === 'object' ? s.payment_intent : null;
      const pm = pi && typeof pi.payment_method === 'object' ? pi.payment_method : null;
      return {
        paid: s.payment_status === 'paid',
        bookingId: s.metadata?.bookingId,
        // If Stripe converted to the payer's currency, compare against the original (source) amount.
        amount: (s.currency_conversion?.amount_total ?? s.amount_total ?? 0) / 100,
        currency: s.currency_conversion?.source_currency ?? s.currency ?? '',
        ref: pi?.id ?? (typeof s.payment_intent === 'string' ? s.payment_intent : undefined),
        method: pm?.card?.wallet?.type === 'apple_pay' ? 'applepay' : 'card',
      };
    },
    webhookEvent(raw, signature) {
      if (!cfg.STRIPE_WEBHOOK_SECRET) throw new AppError(503, 'disabled', 'Webhook secret not configured');
      const e = stripe.webhooks.constructEvent(raw, signature, cfg.STRIPE_WEBHOOK_SECRET);
      const obj = e.data.object as { object?: string; id?: string };
      return { type: e.type, sessionId: obj.object === 'checkout.session' ? obj.id : undefined };
    },
    async refund(ref) {
      await stripe.refunds.create({ payment_intent: ref }, { idempotencyKey: `refund-${ref}` });
    },
  };
}

/**
 * Turn a verified provider payment into an active booking. Idempotent: the
 * webhook and the browser's return trip may both arrive, and only the first
 * one changes anything. Amount and currency must match the booking exactly.
 */
export async function applyVerifiedPayment(ctx: Ctx, v: VerifiedPayment, expectBookingId?: string) {
  const { repo } = ctx;
  if (!v.paid) throw conflict('Payment not completed');
  if (!v.bookingId || (expectBookingId && v.bookingId !== expectBookingId)) throw conflict('Payment does not belong to this booking');
  return repo.tx(async () => {
    const b = await repo.get('bookings', v.bookingId!);
    if (!b) throw conflict('Booking not found for payment');
    const existing = (await repo.list('payments', 'booking_id = ?', b.id)).find((p) => p.ref && p.ref === v.ref);
    if (existing || b.status === 'active' || b.status === 'completed') return { booking: b, already: true };
    if (b.status !== 'signed') {
      ctx.log.error({ booking: b.id, status: b.status, ref: v.ref }, 'paid checkout for a booking that is not awaiting payment: refund manually');
      throw conflict(`Booking is ${b.status}`);
    }
    if (v.currency.toLowerCase() !== 'aed' || Math.round(v.amount * 100) !== Math.round(b.total * 100)) {
      ctx.log.error({ booking: b.id, amount: v.amount, currency: v.currency, expected: b.total }, 'payment amount mismatch');
      throw conflict('Payment amount does not match the booking');
    }
    b.status = 'active'; b.paidAt = now();
    await repo.put('bookings', b);
    await setPlots(ctx, b, 'rented');
    await repo.put('payments', { id: newId('TX-'), bookingId: b.id, amount: b.total, fee: Math.round(b.total * COMMISSION), method: v.method, date: now(), status: 'paid', provider: 'stripe', ref: v.ref });
    await notify(ctx, b.ownerId, `دفعة مستلمة ${b.id} · Payment received`, `${b.total} AED`);
    await notify(ctx, b.growerId, `تم الدفع ${b.id} · Payment confirmed`, 'قطعتك نشطة الآن. · Your plot is now active.');
    ctx.log.info({ booking: b.id, ref: v.ref }, 'payment confirmed by provider');
    return { booking: b, already: false };
  });
}
