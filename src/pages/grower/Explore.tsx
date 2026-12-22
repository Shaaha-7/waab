import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal, Star, Map as MapIcon, List, ShieldCheck } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { Cover } from '../../components/Field';
import { UaeMap } from '../../components/UaeMap';
import { EMIRATES, FACILITIES, FacChips, FacIcon } from '../../components/facilities';
import { Empty, Segmented } from '../../components/ui';
import type { Emirate, Facility, Space } from '../../types';

export /** Moves a soft light across whichever farm card the pointer is over. */
function spotlight(e: React.PointerEvent<HTMLDivElement>) {
  if (e.pointerType === 'touch') return;
  const card = (e.target as HTMLElement).closest<HTMLElement>('.space-card');
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
  card.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
}

function SpaceCard({ s, to }: { s: Space; to: string }) {
  const { t, L, money, num } = useI18n();
  const free = s.plots.filter((p) => p.status === 'available').length;
  const minPrice = Math.min(...s.plots.map((p) => p.price));
  const occ = 1 - free / s.plots.length;
  return (
    <Link to={to} className="space-card">
      <div className="sc-img">
        <Cover space={s} />
        <span className="sc-verified"><ShieldCheck size={13} />{t('verifiedSpace')}</span>
        {s.rating > 0 && <span className="sc-rate"><Star size={12} fill="currentColor" />{s.rating.toFixed(1)}{!!s.reviews && <small> ({num(s.reviews)})</small>}</span>}
      </div>
      <div className="sc-body">
        <div className="sc-row">
          <h3>{L(s.name)}</h3>
          <span className="sc-price">{t('from')} <b>{money(minPrice)}</b>{t('perMonth')}</span>
        </div>
        <p className="muted">{L(s.city)} · {t(`e_${s.emirate}` as TKey)} · {num(s.plots[0]?.area ?? 0)} {t('m2')}</p>
        <div className="occ" title={`${Math.round(occ * 100)}%`}><i style={{ width: `${occ * 100}%` }} /></div>
        <div className="sc-row">
          <span className="sc-free"><b>{num(free)}</b> {t('of')} {num(s.plots.length)} {t('plotsFree')}</span>
          <FacChips list={s.facilities} max={4} />
        </div>
      </div>
    </Link>
  );
}

export default function Explore() {
  const { t, L, num, money } = useI18n();
  const { db } = useStore();
  const [q, setQ] = useState('');
  const [em, setEm] = useState<Emirate | 'all'>('all');
  const [maxPrice, setMaxPrice] = useState(300);
  const [minSize, setMinSize] = useState(0);
  const [facs, setFacs] = useState<Facility[]>([]);
  const [sort, setSort] = useState<'price' | 'size' | 'rating'>('rating');
  const [view, setView] = useState<'list' | 'map'>('list');
  const [showF, setShowF] = useState(false);
  const [active, setActive] = useState<string>();

  const live = db.spaces.filter((s) => s.status === 'published');
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const r = live.filter((s) => {
      if (em !== 'all' && s.emirate !== em) return false;
      if (ql && ![s.name.ar, s.name.en, s.city.ar, s.city.en, t(`e_${s.emirate}` as TKey)].some((x) => x.toLowerCase().includes(ql))) return false;
      if (Math.min(...s.plots.map((p) => p.price)) > maxPrice) return false;
      if ((s.plots[0]?.area ?? 0) < minSize) return false;
      if (!facs.every((f) => s.facilities.includes(f))) return false;
      return true;
    });
    const minP = (s: Space) => Math.min(...s.plots.map((p) => p.price));
    return r.sort((a, b) => sort === 'price' ? minP(a) - minP(b) : sort === 'size' ? b.plots[0].area - a.plots[0].area : b.rating - a.rating);
  }, [live, q, em, maxPrice, minSize, facs, sort, t]);

  const activeCount = (maxPrice < 300 ? 1 : 0) + (minSize > 0 ? 1 : 0) + facs.length;

  return (
    <div className="explore">
      <div className="explore-head">
        <h1 className="page-title">{t('explore')}</h1>
        <div className="search">
          <Search size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPh')} />
          <button className={`filter-btn ${showF ? 'on' : ''}`} onClick={() => setShowF(!showF)}><SlidersHorizontal size={17} />{t('filters')}{activeCount > 0 && <em>{activeCount}</em>}</button>
        </div>
        <div className="chips scroll-x">
          <button className={`chip ${em === 'all' ? 'on' : ''}`} onClick={() => setEm('all')}>{t('all')}</button>
          {EMIRATES.map((e) => <button key={e} className={`chip ${em === e ? 'on' : ''}`} onClick={() => setEm(e)}>{t(`e_${e}` as TKey)}</button>)}
        </div>
        {showF && (
          <div className="filter-panel">
            <label><span>{t('maxPrice')}: <b>{money(maxPrice)}</b></span><input type="range" min={50} max={300} step={10} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} /></label>
            <label><span>{t('minSize')}: <b>{num(minSize)} {t('m2')}</b></span><input type="range" min={0} max={250} step={10} value={minSize} onChange={(e) => setMinSize(+e.target.value)} /></label>
            <div className="fp-facs">
              <span>{t('facilities')}</span>
              <div className="chips">
                {FACILITIES.map((f) => (
                  <button key={f} className={`chip ${facs.includes(f) ? 'on' : ''}`} onClick={() => setFacs(facs.includes(f) ? facs.filter((x) => x !== f) : [...facs, f])}><FacIcon f={f} size={14} />{t(`f_${f}` as TKey)}</button>
                ))}
              </div>
            </div>
            <button className="link-btn" onClick={() => { setMaxPrice(300); setMinSize(0); setFacs([]); }}>{t('clear')}</button>
          </div>
        )}
        <div className="explore-bar">
          <span className="muted"><b>{num(list.length)}</b> {t('results')}</span>
          <div className="row gap">
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label={t('sort')}>
              <option value="rating">{t('sortRating')}</option><option value="price">{t('sortPrice')}</option><option value="size">{t('sortSize')}</option>
            </select>
            <Segmented value={view} onChange={setView} options={[{ v: 'list', label: <><List size={15} />{t('listView')}</> }, { v: 'map', label: <><MapIcon size={15} />{t('mapView')}</> }]} />
          </div>
        </div>
      </div>

      {list.length === 0 ? <Empty>{t('noResults')}</Empty> : view === 'list' ? (
        <div className="card-grid" onPointerMove={spotlight}>{list.map((s, i) => <div key={s.id} className="rise" style={{ animationDelay: `${i * 50}ms` }}><SpaceCard s={s} to={`/grow/space/${s.id}`} /></div>)}</div>
      ) : (
        <div className="map-split">
          <div className="map-wrap"><UaeMap spaces={list} active={active} onPick={(s) => setActive(s.id)} /></div>
          <div className="map-list">
            {list.map((s) => (
              <div key={s.id} onMouseEnter={() => setActive(s.id)} className={active === s.id ? 'hl' : ''}>
                <SpaceCard s={s} to={`/grow/space/${s.id}`} />
              </div>
            ))}
          </div>
        </div>
      )}
      <span className="sr-only">{list.map((s) => L(s.name)).join(', ')}</span>
    </div>
  );
}
