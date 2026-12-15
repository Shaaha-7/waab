import type { Booking } from '../../src/types';
import { rentalEnd } from '../../src/shared/ratings';
import { notify, setPlots, type Ctx } from './context';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Today's date in the UAE (UTC+4) as YYYY-MM-DD, the same format as booking start dates. */
const uaeDate = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(at);
const ago = (iso: string | undefined, at: Date) => (iso ? at.getTime() - new Date(iso).getTime() : 0);

/**
 * One pass over open bookings: send due reminders (each once per booking),
 * finish rentals that have ended and expire bookings whose start date passed
 * before they were confirmed. Safe to run as often as you like.
 */
export async function runReminders(ctx: Ctx, at = new Date()) {
  const { repo } = ctx;
  const today = uaeDate(at);
  const out = { reminders: 0, completed: 0, expired: 0 };
  const open = await repo.list('bookings', "status IN ('requested', 'approved', 'signed', 'active')");

  for (const id of open.map((b) => b.id)) {
    await repo.tx(async () => {
      const b = await repo.get('bookings', id);
      if (!b || !['requested', 'approved', 'signed', 'active'].includes(b.status)) return;
      const sent = new Set(b.reminders ?? []);
      const once = async (key: string, send: () => Promise<unknown>) => {
        if (sent.has(key)) return;
        await send(); sent.add(key); out.reminders++;
      };
      const both = async (title: string, body: string) => { await notify(ctx, b.growerId, title, body); await notify(ctx, b.ownerId, title, body); };

      if (b.status !== 'active' && b.start < today) {
        // Never confirmed in time: release the plots.
        b.status = 'cancelled';
        await setPlots(ctx, b, 'available');
        await both(`انتهت صلاحية الحجز ${b.id} · Booking expired`, 'لم يكتمل الحجز قبل تاريخ البدء، وأصبحت القطع متاحة مجدداً. · The booking was not completed before its start date, so the plots are free again.');
        out.expired++;
      } else if (b.status === 'requested' && ago(b.created, at) > 2 * DAY) {
        await once('respond', () => notify(ctx, b.ownerId, `طلب بانتظار ردك ${b.id} · Request waiting for you`, 'وافق على الطلب أو ارفضه حتى يتمكن المزارع من التخطيط. · Approve or decline so the grower can plan.'));
      } else if (b.status === 'approved' && ago(b.approvedAt ?? b.created, at) > 2 * DAY) {
        await once('sign', () => notify(ctx, b.growerId, `عقدك جاهز للتوقيع ${b.id} · Your contract is ready to sign`, 'وقّع العقد لتثبيت حجزك قبل أن يأخذ أحد آخر القطعة. · Sign to secure your plot.'));
      } else if (b.status === 'signed' && ago(b.signedAt, at) > DAY) {
        await once('pay', () => notify(ctx, b.growerId, `أكمل الدفع ${b.id} · Complete your payment`, 'خطوة أخيرة لتفعيل قطعتك. · One last step to activate your plot.'));
      } else if (b.status === 'active') {
        const end = rentalEnd(b);
        if (at >= end) {
          b.status = 'completed';
          await setPlots(ctx, b, 'available');
          await notify(ctx, b.growerId, `انتهى الإيجار ${b.id} · Rental finished`, 'شكراً لزراعتك معنا! قيّم المزرعة لمساعدة المزارعين الآخرين. · Thanks for growing with us! Rate the farm to help other growers.');
          await notify(ctx, b.ownerId, `انتهى الإيجار ${b.id} · Rental finished`, 'قيّم المستأجر لمساعدة أصحاب المزارع الآخرين. · Rate the grower to help other owners.');
          out.completed++;
        } else if (end.getTime() - at.getTime() <= 7 * DAY) {
          await once('ending', () => both(`ينتهي الإيجار خلال أيام ${b.id} · Rental ends soon`, `آخر يوم: ${end.toISOString().slice(0, 10)}. جهّز الحصاد ونظّف القطعة. · Last day: ${end.toISOString().slice(0, 10)}. Plan your harvest and clear the plot.`));
        }
      }
      b.reminders = [...sent];
      await repo.put('bookings', b as Booking);
    });
  }
  if (out.reminders || out.completed || out.expired) ctx.log.info(out, 'reminders run');
  return out;
}

/** Run now and then every hour. Returns a stop function for graceful shutdown. */
export function scheduleReminders(ctx: Ctx, everyMs = HOUR) {
  const run = () => { runReminders(ctx).catch((err) => ctx.log.error({ err }, 'reminders failed')); };
  run();
  const t = setInterval(run, everyMs);
  t.unref();
  return () => clearInterval(t);
}
