import { Download } from 'lucide-react';
import { useI18n } from '../../i18n';
import { COMMISSION, useStore } from '../../store';
import { Bars, StatusBadge } from '../../components/ui';
import { endOf, lastMonths, monthLabel, rentIn, toCSV } from '../../lib';

export default function OwnerIncome() {
  const { t, L, money, num, date, lang } = useI18n();
  const { db, me } = useStore();
  const bookings = db.bookings.filter((b) => b.ownerId === me!.id);
  const running = bookings.filter((b) => ['active', 'signed', 'completed'].includes(b.status));
  const chart = lastMonths(6).map(({ s, e }) => {
    const gross = rentIn(bookings, s, e);
    return { label: monthLabel(s, lang), value: gross, sub: Math.round(gross * (1 - COMMISSION)) };
  });
  return (
    <div>
      <div className="row between wrap">
        <h1 className="page-title">{t('income')}</h1>
        <button className="btn ghost" onClick={() => toCSV([['ID', 'Space', 'Grower', 'Start', 'Months', 'Total', 'Net', 'Status'], ...running.map((b) => [b.id, db.spaces.find((s) => s.id === b.spaceId)!.name.en, db.users.find((u) => u.id === b.growerId)?.name ?? '', b.start, b.months, b.total, Math.round(b.total * (1 - COMMISSION)), b.status])])}><Download size={16} />{t('export')}</button>
      </div>
      <section className="panel">
        <div className="row between"><h2>{t('income12')}</h2><span className="legend"><span><i className="lg-av" />{t('total')}</span><span><i className="lg-sel" />{t('net')}</span></span></div>
        <Bars data={chart} format={(n) => num(n)} />
      </section>
      <section className="panel">
        <h2>{t('activeContracts')}</h2>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>#</th><th>{t('mySpaces')}</th><th>{t('grower')}</th><th>{t('term')}</th><th>{t('monthly')}</th><th>{t('net')}</th><th>{t('status')}</th></tr></thead>
            <tbody>
              {running.map((b) => {
                const s = db.spaces.find((x) => x.id === b.spaceId)!;
                return (
                  <tr key={b.id}>
                    <td className="mono" dir="ltr">{b.id}</td><td>{L(s.name)}</td><td>{db.users.find((u) => u.id === b.growerId)?.name}</td>
                    <td>{date(b.start)} → {date(endOf(b).toISOString())}</td><td>{money(b.monthly)}</td><td>{money(b.monthly * (1 - COMMISSION))}</td><td><StatusBadge s={b.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
