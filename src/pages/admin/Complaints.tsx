import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { Avatar, Empty, Segmented } from '../../components/ui';
import { Stars } from '../../components/Reviews';

export default function AdminComplaints() {
  const { t, date } = useI18n();
  const { db, actions } = useStore();
  const [f, setF] = useState<'open' | 'resolved' | 'reviews'>('open');
  const list = f === 'reviews' ? [] : db.complaints.filter((c) => c.status === f);
  return (
    <div>
      <h1 className="page-title">{t('complaints')}</h1>
      <Segmented value={f} onChange={setF} options={[{ v: 'open', label: `${t('open')} (${db.complaints.filter((c) => c.status === 'open').length})` }, { v: 'resolved', label: t('resolved') }, { v: 'reviews', label: `${t('reviews')} (${db.reviews.length})` }]} />
      {f === 'reviews' && <ReviewModeration />}
      {f !== 'reviews' && <div className="stack mt">
        {list.length === 0 ? <Empty>{t('nothing')}</Empty> : list.map((c) => {
          const u = db.users.find((x) => x.id === c.fromId);
          return (
            <article key={c.id} className="complaint">
              <Avatar name={u?.name ?? '?'} />
              <div className="grow">
                <div className="row between wrap"><b>{c.subject}</b><span className="mono muted small" dir="ltr">{c.id}{c.bookingId && ` · ${c.bookingId}`}</span></div>
                <p>{c.body}</p>
                <small className="muted">{u?.name} · {date(c.date)}</small>
              </div>
              {c.status === 'open' && (
                <div className="row gap">
                  <button className="btn small ghost" onClick={() => actions.sendNotice(c.fromId, `${c.id}: ${c.subject}`, 'فريق وَعْب يتابع شكواك · The Wa\'ab team is on it.')}>{t('reply')}</button>
                  <button className="btn small gold" onClick={() => actions.resolveComplaint(c.id)}><CheckCircle2 size={15} />{t('resolve')}</button>
                </div>
              )}
            </article>
          );
        })}
      </div>}
    </div>
  );
}

/** Every review, newest first. Hiding one removes it from public view and from the average. */
function ReviewModeration() {
  const { t, L, date } = useI18n();
  const { db, actions } = useStore();
  if (!db.reviews.length) return <Empty>{t('nothing')}</Empty>;
  return (
    <div className="stack mt">
      {db.reviews.map((r) => {
        const from = db.users.find((u) => u.id === r.fromId);
        const target = r.about === 'space' ? L(db.spaces.find((s) => s.id === r.toId)?.name ?? { ar: r.toId, en: r.toId }) : db.users.find((u) => u.id === r.toId)?.name ?? r.toId;
        return (
          <article key={r.id} className={`complaint ${r.hidden ? 'is-hidden' : ''}`}>
            <Avatar name={from?.name ?? '?'} hue={r.about === 'space' ? 95 : 40} />
            <div className="grow">
              <div className="row between wrap"><span className="row gap"><Stars value={r.stars} /><b>{target}</b>{r.hidden && <span className="tag">{t('hiddenTag')}</span>}</span><span className="mono muted small" dir="ltr">{r.bookingId}</span></div>
              {r.comment && <p>{r.comment}</p>}
              <small className="muted">{from?.name} · {date(r.date)}</small>
            </div>
            <button className="btn small ghost" onClick={() => actions.hideReview(r.id, !r.hidden)}>
              {r.hidden ? <><Eye size={15} />{t('showReview')}</> : <><EyeOff size={15} />{t('hideReview')}</>}
            </button>
          </article>
        );
      })}
    </div>
  );
}
