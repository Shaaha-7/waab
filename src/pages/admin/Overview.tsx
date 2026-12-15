import { Download, Users, Map as MapIcon, Coins, Landmark } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { Bars, Stat, StatusBadge } from '../../components/ui';
import { EMIRATES } from '../../components/facilities';
import { UaeMap } from '../../components/UaeMap';
import { lastMonths, monthLabel, toCSV } from '../../lib';

export default function AdminOverview() {
  const { t, L, money, num, date, lang } = useI18n();
  const { db } = useStore();
  const paid = db.payments.filter((p) => p.status === 'paid');
  const gmv = paid.reduce((a, p) => a + p.amount, 0);
  const rev = paid.reduce((a, p) => a + p.fee, 0);
  const live = db.spaces.filter((s) => s.status === 'published');
  const chart = lastMonths(6).map(({ s, e }) => {
    const inM = paid.filter((p) => new Date(p.date) >= s && new Date(p.date) < e);
    return { label: monthLabel(s, lang), value: inM.reduce((a, p) => a + p.amount, 0), sub: inM.reduce((a, p) => a + p.fee, 0) };
  });
  const byEm = EMIRATES.map((e) => {
    const plots = live.filter((s) => s.emirate === e).flatMap((s) => s.plots);
    return { e, rented: plots.filter((p) => p.status === 'rented').length, total: plots.length };
  }).filter((x) => x.total > 0);
  const maxEm = Math.max(1, ...byEm.map((x) => x.total));
  const funnel = (['requested', 'approved', 'signed', 'active'] as const).map((s) => ({ s, n: db.bookings.filter((b) => b.status === s || (s !== 'active' && ['approved', 'signed', 'active', 'completed'].slice(['requested', 'approved', 'signed'].indexOf(s)).includes(b.status))).length }));
  const maxF = Math.max(1, ...funnel.map((f) => f.n));

  return (
    <div>
      <div className="row between wrap">
        <h1 className="page-title">{t('overview')}</h1>
        <button className="btn ghost" onClick={() => toCSV([['Booking', 'Space', 'Emirate', 'Status', 'Months', 'Total AED'], ...db.bookings.map((b) => { const s = db.spaces.find((x) => x.id === b.spaceId)!; return [b.id, s.name.en, s.emirate, b.status, b.months, b.total]; })])}><Download size={16} />{t('export')}</button>
      </div>
      <div className="stat-grid">
        <Stat tone="dark" label={t('revenue')} value={money(rev)} hint="10%" icon={<Coins size={18} />} />
        <Stat label={t('gmv')} value={money(gmv)} icon={<Landmark size={18} />} />
        <Stat label={t('liveListings')} value={num(live.length)} hint={`${num(db.spaces.filter((s) => s.status === 'pending').length)} ${t('l_pending')}`} icon={<MapIcon size={18} />} />
        <Stat tone="gold" label={t('totalUsers')} value={num(db.users.length)} icon={<Users size={18} />} />
      </div>

      <div className="two-col">
        <section className="panel">
          <div className="row between"><h2>{t('gmv')}</h2><span className="legend"><span><i className="lg-av" />{t('gmv')}</span><span><i className="lg-sel" />{t('revenue')}</span></span></div>
          <Bars data={chart} format={(n) => num(n)} />
        </section>
        <section className="panel">
          <h2>{t('bookingsByEmirate')}</h2>
          <div className="hbars">
            {byEm.map((x) => (
              <div key={x.e} className="hbar">
                <span>{t(`e_${x.e}` as TKey)}</span>
                <div className="hb-track"><i className="hb-total" style={{ width: `${(x.total / maxEm) * 100}%` }}><i className="hb-fill" style={{ width: `${(x.rented / x.total) * 100}%` }} /></i></div>
                <b>{num(x.rented)}/{num(x.total)}</b>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="two-col">
        <section className="panel">
          <h2>{t('funnel')}</h2>
          <div className="funnel">
            {funnel.map((f, i) => (
              <div key={f.s} className="fn-row" style={{ width: `${40 + (f.n / maxF) * 60}%`, background: `color-mix(in srgb, var(--forest) ${100 - i * 12}%, var(--olive))` }}>
                <span>{t(`s_${f.s}` as TKey)}</span><b>{num(f.n)}</b>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>{t('liveListings')}</h2>
          <div className="map-wrap small"><UaeMap spaces={live} /></div>
        </section>
      </div>

      <section className="panel">
        <h2>{t('recentActivity')}</h2>
        <ul className="activity">
          {db.bookings.slice(0, 6).map((b) => {
            const s = db.spaces.find((x) => x.id === b.spaceId)!;
            return <li key={b.id}><span className="mono" dir="ltr">{b.id}</span><span>{db.users.find((u) => u.id === b.growerId)?.name} → {L(s.name)}</span><StatusBadge s={b.status} /><time>{date(b.created)}</time></li>;
          })}
        </ul>
      </section>
    </div>
  );
}
