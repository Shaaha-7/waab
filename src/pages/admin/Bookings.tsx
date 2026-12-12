import { useState } from 'react';
import { FileText } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { Modal, Segmented, StatusBadge } from '../../components/ui';
import { ContractDoc } from '../../components/ContractDoc';
import type { Booking } from '../../types';

export default function AdminBookings() {
  const { t, L, money, num, date } = useI18n();
  const { db } = useStore();
  const [f, setF] = useState<'all' | 'open' | 'active'>('all');
  const [view, setView] = useState<Booking | null>(null);
  const list = db.bookings.filter((b) => f === 'all' || (f === 'active' ? b.status === 'active' : ['requested', 'approved', 'signed'].includes(b.status)));
  return (
    <div>
      <h1 className="page-title">{t('bookings')}</h1>
      <Segmented value={f} onChange={setF} options={[{ v: 'all', label: t('all') }, { v: 'open', label: t('requests') }, { v: 'active', label: t('s_active') }]} />
      <div className="table-wrap mt">
        <table className="tbl">
          <thead><tr><th>#</th><th>{t('grower')}</th><th>{t('owner')}</th><th>{t('mySpaces')}</th><th>{t('term')}</th><th>{t('total')}</th><th>{t('status')}</th><th /></tr></thead>
          <tbody>
            {list.map((b) => {
              const s = db.spaces.find((x) => x.id === b.spaceId)!;
              return (
                <tr key={b.id}>
                  <td className="mono" dir="ltr">{b.id}</td>
                  <td>{db.users.find((u) => u.id === b.growerId)?.name}</td>
                  <td>{db.users.find((u) => u.id === b.ownerId)?.name}</td>
                  <td>{L(s.name)} <small className="muted" dir="ltr">{s.plots.filter((p) => b.plotIds.includes(p.id)).map((p) => p.label).join(',')}</small></td>
                  <td>{date(b.start)} · {num(b.months)} {t('months')}</td>
                  <td>{money(b.total)}</td>
                  <td><StatusBadge s={b.status} /></td>
                  <td><button className="icon-btn" onClick={() => setView(b)} aria-label={t('viewContract')}><FileText size={16} /></button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Modal open={!!view} onClose={() => setView(null)} title={t('viewContract')} wide>{view && <ContractDoc b={view} />}</Modal>
    </div>
  );
}
