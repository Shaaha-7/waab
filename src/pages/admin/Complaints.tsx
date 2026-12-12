import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { Avatar, Empty, Segmented } from '../../components/ui';

export default function AdminComplaints() {
  const { t, date } = useI18n();
  const { db, actions } = useStore();
  const [f, setF] = useState<'open' | 'resolved'>('open');
  const list = db.complaints.filter((c) => c.status === f);
  return (
    <div>
      <h1 className="page-title">{t('complaints')}</h1>
      <Segmented value={f} onChange={setF} options={[{ v: 'open', label: `${t('open')} (${db.complaints.filter((c) => c.status === 'open').length})` }, { v: 'resolved', label: t('resolved') }]} />
      <div className="stack mt">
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
      </div>
    </div>
  );
}
