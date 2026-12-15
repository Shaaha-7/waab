import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Landmark, Smartphone, Check, Lock } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { ReviewButton } from '../../components/Reviews';
import { Cover } from '../../components/Field';
import { ContractDoc } from '../../components/ContractDoc';
import { Empty, Modal, SignaturePad, StatusBadge, useToast } from '../../components/ui';
import type { Booking, Payment } from '../../types';

const STEPS = ['requested', 'approved', 'signed', 'active'] as const;

export function Stepper({ b }: { b: Booking }) {
  const { t } = useI18n();
  const idx = b.status === 'completed' ? 4 : STEPS.indexOf(b.status as (typeof STEPS)[number]);
  if (idx < 0) return null;
  return (
    <ol className="stepper">
      {STEPS.map((s, i) => <li key={s} className={i < idx || b.status === 'active' ? 'done' : i === idx ? 'now' : ''}><i />{t(`s_${s}` as TKey)}</li>)}
    </ol>
  );
}

export default function Contracts() {
  const { t, L, money, num, date } = useI18n();
  const { db, me, actions, flags } = useStore();
  const toast = useToast();
  const [signing, setSigning] = useState<Booking | null>(null);
  const [paying, setPaying] = useState<Booking | null>(null);
  const [viewing, setViewing] = useState<Booking | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [method, setMethod] = useState<Payment['method']>('applepay');
  const [busy, setBusy] = useState(false);

  const mine = db.bookings.filter((b) => b.growerId === me!.id);
  const stripe = flags.has('stripe');

  // Returning from Stripe Checkout: ?checkout=success&booking=WB-1021&session_id=cs_...
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const outcome = q.get('checkout');
    if (!outcome) return;
    history.replaceState(null, '', window.location.pathname + window.location.hash); // don't repeat on reload
    const id = q.get('booking') ?? '';
    const sessionId = q.get('session_id') ?? '';
    if (outcome !== 'success' || !/^WB-\d+$/.test(id) || !/^cs_\w+$/.test(sessionId)) { toast(t('payCancelled')); return; }
    (async () => {
      // Stripe usually confirms instantly; allow a few seconds for slower confirmations.
      for (let i = 0; i < 6; i++) {
        const status = await actions.confirmPayment(id, sessionId);
        if (status === 'active') { toast(t('paid')); return; }
        if (status === null) return; // error already shown
        if (i === 0) toast(t('payProcessing'));
        await new Promise((r) => setTimeout(r, 2500));
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <h1 className="page-title">{t('contracts')}</h1>
      {mine.length === 0 ? <Empty><Link to="/grow/explore" className="link-btn">{t('noBookings')}</Link></Empty> : (
        <div className="stack">
          {mine.map((b) => {
            const s = db.spaces.find((x) => x.id === b.spaceId)!;
            const plots = s.plots.filter((p) => b.plotIds.includes(p.id));
            return (
              <article key={b.id} className="booking-row">
                <div className="br-img"><Cover space={s} /></div>
                <div className="br-main">
                  <div className="row between"><h3>{L(s.name)}</h3><StatusBadge s={b.status} /></div>
                  <p className="muted"><span className="mono" dir="ltr">{b.id}</span> · <span dir="ltr">{plots.map((p) => p.label).join(', ')}</span> · {num(b.months)} {t('months')} · {date(b.start)}</p>
                  <Stepper b={b} />
                </div>
                <div className="br-side">
                  <b className="br-total">{money(b.total)}</b>
                  {b.status === 'approved' && <button className="btn gold" onClick={() => { setSigning(b); setSig(null); setAgree(false); }}>{t('signContract')}</button>}
                  {b.status === 'signed' && <button className="btn gold" onClick={() => setPaying(b)}>{t('payNow')}</button>}
                  {['signed', 'active', 'completed'].includes(b.status) && <button className="btn ghost" onClick={() => setViewing(b)}>{t('viewContract')}</button>}
                  {b.status === 'requested' && <button className="btn ghost" onClick={() => actions.cancelBooking(b.id)}>{t('cancel')}</button>}
                  <ReviewButton booking={b} />
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal open={!!signing} onClose={() => setSigning(null)} title={t('signContract')} wide>
        {signing && (
          <>
            <ContractDoc b={signing} />
            <SignaturePad onChange={setSig} />
            <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />{t('agree')}</label>
            <button className="btn gold big full" disabled={!sig || !agree} onClick={async () => { const b = signing; if (await actions.signBooking(b.id, sig!)) { setSigning(null); setPaying({ ...b, status: 'signed' }); } }}>{t('confirmSign')}</button>
          </>
        )}
      </Modal>

      <Modal open={!!paying} onClose={() => !busy && setPaying(null)} title={t('payment')}>
        {paying && (
          <div className="pay">
            <div className="pay-amount"><span>{t('total')}</span><b>{money(paying.total)}</b><small className="mono" dir="ltr">{paying.id}</small></div>
            {!stripe && <><span className="fld-l">{t('payMethod')}</span>
            <div className="pay-methods">
              {([['applepay', <Smartphone key="a" />, t('applePay')], ['card', <CreditCard key="c" />, t('card')], ['bank', <Landmark key="b" />, t('bank')]] as const).map(([v, icon, label]) => (
                <button key={v} className={method === v ? 'on' : ''} onClick={() => setMethod(v)}>{icon}<span>{label}</span>{method === v && <Check size={16} className="pm-check" />}</button>
              ))}
            </div></>}
            <p className="muted small row gap"><Lock size={13} />{stripe ? t('stripePay') : t('demoPay')}</p>
            <button className={`btn gold big full ${busy ? 'loading' : ''}`} disabled={busy} onClick={async () => {
              setBusy(true);
              const ok = await actions.payBooking(paying.id, method);
              if (ok === 'redirect') return; // leaving for Stripe; keep the button busy
              setBusy(false);
              if (ok) { setPaying(null); toast(t('paid')); }
            }}>{stripe ? t('payContinue') : `${t('payTotal')} ${money(paying.total)}`}</button>
          </div>
        )}
      </Modal>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={t('viewContract')} wide>
        {viewing && <ContractDoc b={db.bookings.find((x) => x.id === viewing.id)!} />}
      </Modal>
    </div>
  );
}
