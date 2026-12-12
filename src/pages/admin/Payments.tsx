import { Download } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { Stat } from '../../components/ui';
import { toCSV } from '../../lib';

export default function AdminPayments() {
  const { t, money, date } = useI18n();
  const { db, actions } = useStore();
  const paid = db.payments.filter((p) => p.status === 'paid');
  const methodKey: Record<string, TKey> = { card: 'card', applepay: 'applePay', bank: 'bank' };
  return (
    <div>
      <div className="row between wrap">
        <h1 className="page-title">{t('payments')}</h1>
        <button className="btn ghost" onClick={() => toCSV([['TX', 'Booking', 'Amount', 'Commission', 'Method', 'Date', 'Status'], ...db.payments.map((p) => [p.id, p.bookingId, p.amount, p.fee, p.method, p.date.slice(0, 10), p.status])])}><Download size={16} />{t('export')}</button>
      </div>
      <div className="stat-grid three">
        <Stat tone="dark" label={t('gmv')} value={money(paid.reduce((a, p) => a + p.amount, 0))} />
        <Stat label={t('revenue')} value={money(paid.reduce((a, p) => a + p.fee, 0))} />
        <Stat tone="gold" label={t('refunded')} value={money(db.payments.filter((p) => p.status === 'refunded').reduce((a, p) => a + p.amount, 0))} />
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>TX</th><th>#</th><th>{t('amount')}</th><th>{t('fee')}</th><th>{t('method')}</th><th>{t('date')}</th><th>{t('status')}</th><th /></tr></thead>
          <tbody>
            {db.payments.map((p) => (
              <tr key={p.id} className={p.status === 'refunded' ? 'dim' : ''}>
                <td className="mono" dir="ltr">{p.id}</td><td className="mono" dir="ltr">{p.bookingId}</td>
                <td>{money(p.amount)}</td><td>{money(p.fee)}</td><td>{t(methodKey[p.method])}</td><td>{date(p.date)}</td>
                <td><span className={`badge ${p.status === 'paid' ? 'leaf' : 'mute'}`}>{p.status === 'paid' ? t('s_active') : t('refunded')}</span></td>
                <td>{p.status === 'paid' && <button className="btn small ghost" onClick={() => confirm(`${t('refund')} ${p.id}?`) && actions.refund(p.id)}>{t('refund')}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
