import { Check, X, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { RatingBadge, ReviewButton } from '../../components/Reviews';
import { Avatar, Empty, Segmented, StatusBadge, useToast } from '../../components/ui';
import { useState } from 'react';
import type { Booking } from '../../types';

export function RequestCard({ b, compact }: { b: Booking; compact?: boolean }) {
  const { t, L, money, num, date } = useI18n();
  const { db, actions } = useStore();
  const toast = useToast();
  const s = db.spaces.find((x) => x.id === b.spaceId)!;
  const g = db.users.find((u) => u.id === b.growerId);
  return (
    <article className={`req ${compact ? 'compact' : ''}`}>
      <Avatar name={g?.name ?? '?'} hue={90} />
      <div className="req-main">
        <div className="row gap wrap"><b>{g?.name}</b>{g?.verified && <ShieldCheck size={14} className="leaf-t" />}<span title={t('growerRating')}><RatingBadge rating={g?.rating ?? 0} count={g?.reviews} /></span><StatusBadge s={b.status} /></div>
        <p className="muted small"><span className="mono" dir="ltr">{b.id}</span> · {L(s.name)} · <span dir="ltr">{s.plots.filter((p) => b.plotIds.includes(p.id)).map((p) => p.label).join(', ')}</span></p>
        {!compact && <p className="muted small">{num(b.months)} {t('months')} · {date(b.start)}</p>}
      </div>
      <b className="req-amt">{money(b.total)}</b>
      {b.status === 'requested' && (
        <div className="req-act">
          <button className="btn small gold" aria-label={compact ? t('approve') : undefined} onClick={() => { actions.decideBooking(b.id, true); toast(`${b.id} ✓`); }}><Check size={15} />{!compact && t('approve')}</button>
          <button className="btn small ghost" onClick={() => actions.decideBooking(b.id, false)} aria-label={t('reject')}><X size={15} />{!compact && t('reject')}</button>
        </div>
      )}
      {!compact && <div className="req-act"><ReviewButton booking={b} /></div>}
    </article>
  );
}

export default function OwnerRequests() {
  const { t } = useI18n();
  const { db, me } = useStore();
  const [f, setF] = useState<'new' | 'all'>('new');
  const list = db.bookings.filter((b) => b.ownerId === me!.id && (f === 'all' || b.status === 'requested'));
  return (
    <div>
      <h1 className="page-title">{t('requests')}</h1>
      <Segmented value={f} onChange={setF} options={[{ v: 'new', label: t('pendingReq') }, { v: 'all', label: t('all') }]} />
      <div className="stack mt">{list.length === 0 ? <Empty>{t('nothing')}</Empty> : list.map((b) => <RequestCard key={b.id} b={b} />)}</div>
    </div>
  );
}
