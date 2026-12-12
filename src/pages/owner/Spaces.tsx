import { Link } from 'react-router-dom';
import { Plus, Pencil } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { Cover } from '../../components/Field';
import { Empty, ListingBadge } from '../../components/ui';
import { FacChips } from '../../components/facilities';

export default function OwnerSpaces() {
  const { t, L, num, money } = useI18n();
  const { db, me } = useStore();
  const spaces = db.spaces.filter((s) => s.ownerId === me!.id);
  return (
    <div>
      <div className="row between wrap">
        <h1 className="page-title">{t('mySpaces')}</h1>
        <Link to="/own/spaces/new" className="btn gold"><Plus size={17} />{t('addSpace')}</Link>
      </div>
      {spaces.length === 0 ? <Empty>{t('noSpaces')}</Empty> : (
        <div className="card-grid">
          {spaces.map((s) => {
            const rented = s.plots.filter((p) => p.status === 'rented').length;
            return (
              <article key={s.id} className="space-card static">
                <div className="sc-img"><Cover space={s} /></div>
                <div className="sc-body">
                  <div className="sc-row"><h3>{L(s.name)}</h3><ListingBadge s={s.status} /></div>
                  <p className="muted">{L(s.city)} · {t(`e_${s.emirate}` as TKey)}</p>
                  {s.status === 'rejected' && s.reviewNote && <p className="note-box small">{s.reviewNote}</p>}
                  <div className="occ"><i style={{ width: `${(rented / s.plots.length) * 100}%` }} /></div>
                  <div className="sc-row"><span className="muted small">{num(rented)}/{num(s.plots.length)} {t('plotsRented')} · {money(s.plots[0]?.price ?? 0)}{t('perMonth')}</span><FacChips list={s.facilities} max={3} /></div>
                  <Link className="btn ghost small" to={`/own/spaces/${s.id}`}><Pencil size={14} />{t('editSpace')}</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
