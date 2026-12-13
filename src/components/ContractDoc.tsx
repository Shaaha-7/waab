import { useI18n } from '../i18n';
import { useStore } from '../store';
import type { Booking } from '../types';
import { Logo } from './ui';

export function ContractDoc({ b }: { b: Booking }) {
  const { t, L, money, num, date } = useI18n();
  const { db } = useStore();
  const s = db.spaces.find((x) => x.id === b.spaceId);
  const owner = db.users.find((u) => u.id === b.ownerId);
  const grower = db.users.find((u) => u.id === b.growerId);
  const plots = s?.plots.filter((p) => b.plotIds.includes(p.id)) ?? [];
  const end = new Date(b.start); end.setMonth(end.getMonth() + b.months);
  return (
    <article className="contract">
      <header>
        <Logo size={38} />
        <div><h2>{t('contractTitle')}</h2><span className="mono" dir="ltr">{b.id}</span></div>
        <div className="seal" aria-hidden><span translate="no">{t('brand')}</span></div>
      </header>
      <section className="c-grid">
        <div><span>{t('lessor')}</span><b>{owner?.name}</b></div>
        <div><span>{t('lessee')}</span><b>{grower?.name}</b></div>
        <div><span>{s && L(s.name)}</span><b>{s && L(s.city)} · <span dir="ltr">{plots.map((p) => p.label).join(', ')}</span></b></div>
        <div><span>{t('area')}</span><b>{num(plots.reduce((a, p) => a + p.area, 0))} {t('m2')}</b></div>
        <div><span>{t('term')}</span><b>{date(b.start)} → {date(end.toISOString())}</b></div>
        <div><span>{t('total')}</span><b>{money(b.total)} <small className="muted">({money(b.monthly)} {t('perMonth')})</small></b></div>
      </section>
      <h3>{t('clauses')}</h3>
      <ol className="clauses">{(['c1', 'c2', 'c3', 'c4', 'c5'] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
      {b.signedAt && (
        <footer className="c-sign">
          {b.signature ? <img src={b.signature} alt="signature" /> : <span className="sig-script">{grower?.name}</span>}
          <small>{t('signedOn')} {date(b.signedAt)}</small>
        </footer>
      )}
    </article>
  );
}
