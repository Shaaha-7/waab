import { Link } from 'react-router-dom';
import { Plus, Wallet, TrendingUp, PieChart, Inbox } from 'lucide-react';
import { useI18n } from '../../i18n';
import { COMMISSION, useStore } from '../../store';
import { FieldArt } from '../../components/Field';
import { Bars, ListingBadge, Stat, Empty } from '../../components/ui';
import { lastMonths, monthLabel, rentIn } from '../../lib';
import { RequestCard } from './Requests';

export default function OwnerDashboard() {
  const { t, L, money, num, lang } = useI18n();
  const { db, me } = useStore();
  const spaces = db.spaces.filter((s) => s.ownerId === me!.id);
  const bookings = db.bookings.filter((b) => b.ownerId === me!.id);
  const active = bookings.filter((b) => b.status === 'active');
  const pending = bookings.filter((b) => b.status === 'requested');
  const monthly = active.reduce((a, b) => a + b.monthly, 0) * (1 - COMMISSION);
  const earned = db.payments.filter((p) => p.status === 'paid' && bookings.some((b) => b.id === p.bookingId)).reduce((a, p) => a + p.amount - p.fee, 0);
  const allPlots = spaces.filter((s) => s.status === 'published').flatMap((s) => s.plots);
  const occ = allPlots.length ? allPlots.filter((p) => p.status === 'rented').length / allPlots.length : 0;
  const chart = lastMonths(6).map(({ s, e }) => ({ label: monthLabel(s, lang), value: Math.round(rentIn(bookings, s, e) * (1 - COMMISSION)) }));

  return (
    <div>
      <div className="row between wrap">
        <h1 className="page-title">{t('dashboard')}</h1>
        <Link to="/own/spaces/new" className="btn gold"><Plus size={17} />{t('addSpace')}</Link>
      </div>
      <div className="stat-grid">
        <Stat tone="dark" label={t('monthlyIncome')} value={money(monthly)} hint={t('net')} icon={<Wallet size={18} />} />
        <Stat label={t('totalEarned')} value={money(earned)} icon={<TrendingUp size={18} />} />
        <Stat label={t('occupancy')} value={`${Math.round(occ * 100)}%`} hint={`${num(allPlots.filter((p) => p.status === 'rented').length)} / ${num(allPlots.length)}`} icon={<PieChart size={18} />} />
        <Stat tone="gold" label={t('pendingReq')} value={num(pending.length)} icon={<Inbox size={18} />} />
      </div>

      <div className="two-col">
        <section className="panel">
          <h2>{t('income12')}</h2>
          <Bars data={chart} format={(n) => num(n)} />
        </section>
        <section className="panel">
          <div className="row between"><h2>{t('pendingReq')}</h2><Link to="/own/requests" className="link-btn">{t('requests')}</Link></div>
          {pending.length === 0 ? <p className="muted">{t('nothing')}</p> : <div className="stack-s">{pending.slice(0, 3).map((b) => <RequestCard key={b.id} b={b} compact />)}</div>}
        </section>
      </div>

      <h2 className="section-title">{t('mySpaces')}</h2>
      {spaces.length === 0 ? <Empty>{t('noSpaces')}</Empty> : (
        <div className="farm-strip">
          {spaces.map((s) => {
            const rented = s.plots.filter((p) => p.status === 'rented').length;
            return (
              <Link key={s.id} to={`/own/spaces/${s.id}`} className="farm-tile">
                <FieldArt space={s} labels />
                <div className="ft-body">
                  <div className="row between"><b>{L(s.name)}</b><ListingBadge s={s.status} /></div>
                  <div className="occ"><i style={{ width: `${(rented / s.plots.length) * 100}%` }} /></div>
                  <small className="muted">{num(rented)}/{num(s.plots.length)} {t('plotsRented')}</small>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
