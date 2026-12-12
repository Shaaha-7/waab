import { useState } from 'react';
import { Check, Undo2, MapPin, ShieldCheck } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { FieldArt } from '../../components/Field';
import { FacChips } from '../../components/facilities';
import { Empty, ListingBadge, Segmented, useToast } from '../../components/ui';
import type { ListingStatus } from '../../types';

export default function AdminListings() {
  const { t, L, num, money, date } = useI18n();
  const { db, actions } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<ListingStatus | 'all'>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const list = db.spaces.filter((s) => tab === 'all' || s.status === tab);

  return (
    <div>
      <h1 className="page-title">{t('verifyQueue')}</h1>
      <Segmented value={tab} onChange={setTab} options={[
        { v: 'pending', label: `${t('l_pending')} (${db.spaces.filter((s) => s.status === 'pending').length})` },
        { v: 'published', label: t('l_published') }, { v: 'rejected', label: t('l_rejected') }, { v: 'all', label: t('all') },
      ]} />
      <div className="stack mt">
        {list.length === 0 ? <Empty>{t('nothing')}</Empty> : list.map((s) => {
          const owner = db.users.find((u) => u.id === s.ownerId);
          return (
            <article key={s.id} className="review">
              <div className="rv-art">{s.photos[0] ? <img src={s.photos[0]} alt="" className="cover-img" /> : <FieldArt space={s} labels />}</div>
              <div className="rv-main">
                <div className="row between wrap"><h3>{L(s.name)}</h3><ListingBadge s={s.status} /></div>
                <p className="muted row gap"><MapPin size={14} />{L(s.city)} · {t(`e_${s.emirate}` as TKey)} · <span dir="ltr" className="mono">{s.lat}, {s.lng}</span></p>
                <p className="muted small">{t('owner')}: <b>{owner?.name}</b> {owner?.verified && <ShieldCheck size={13} className="leaf-t" />} · {date(s.created)}</p>
                <div className="kv-row">
                  <div><span>{t('area')}</span><b>{num(s.totalArea)} {t('m2')}</b></div>
                  <div><span>{t('plotsSel')}</span><b>{num(s.plots.length)}</b></div>
                  <div><span>{t('monthly')}</span><b>{money(s.plots[0]?.price ?? 0)}</b></div>
                  <div><span>{t('uploadPhotos')}</span><b>{num(s.photos.length)}</b></div>
                </div>
                <FacChips list={s.facilities} />
                <p className="prose small">{L(s.description)}</p>
                {s.status !== 'published' && (
                  <div className="rv-act">
                    <input placeholder={t('notePh')} value={notes[s.id] ?? ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} />
                    <button className="btn ghost" onClick={() => { actions.reviewSpace(s.id, false, notes[s.id]); toast(t('rejectWithNote')); }}><Undo2 size={15} />{t('rejectWithNote')}</button>
                    <button className="btn gold" onClick={() => { actions.reviewSpace(s.id, true); toast(t('l_published')); }}><Check size={15} />{t('approvePublish')}</button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
