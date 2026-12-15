import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPin, ShieldCheck, Star, Ruler } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { FieldArt } from '../../components/Field';
import { FacChips } from '../../components/facilities';
import { Avatar, Empty, useToast } from '../../components/ui';
import { RatingBadge, ReviewList, Stars } from '../../components/Reviews';
import type { Plot } from '../../types';

export default function SpaceDetail({ standalone }: { standalone?: boolean }) {
  const { id } = useParams();
  const { t, L, money, num, dir } = useI18n();
  const { db, me, actions } = useStore();
  const nav = useNavigate();
  const toast = useToast();
  const s = db.spaces.find((x) => x.id === id);
  const [sel, setSel] = useState<string[]>([]);
  const [months, setMonths] = useState(6);
  const [start, setStart] = useState(() => new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10));
  const [photo, setPhoto] = useState(0);
  const Back = dir === 'rtl' ? ArrowRight : ArrowLeft;

  if (!s) return <Empty>{t('nothing')}</Empty>;
  const owner = db.users.find((u) => u.id === s.ownerId);
  const plots = s.plots.filter((p) => sel.includes(p.id));
  const monthly = plots.reduce((a, p) => a + p.price, 0);
  const toggle = (p: Plot) => setSel((x) => (x.includes(p.id) ? x.filter((i) => i !== p.id) : [...x, p.id]));
  const free = s.plots.filter((p) => p.status === 'available').length;

  const [busy, setBusy] = useState(false);
  const book = async () => {
    if (!me) return nav(`/auth?next=/grow/space/${s.id}`);
    if (!sel.length) return toast(t('selectPlotFirst'));
    setBusy(true);
    const id = await actions.requestBooking(s.id, sel, months, start);
    setBusy(false);
    if (!id) { setSel([]); return; } // e.g. someone else just took the plot: map is refreshed
    toast(t('requestSent'));
    nav('/grow/contracts');
  };

  return (
    <div className={`detail ${standalone ? 'standalone' : ''}`}>
      <button className="link-btn back" onClick={() => nav(-1)}><Back size={16} />{t('back')}</button>

      <div className="detail-hero">
        <div className="gallery">
          {s.photos.length ? <img src={s.photos[photo]} alt="" /> : <FieldArt space={s} />}
          {s.photos.length > 1 && <div className="thumbs">{s.photos.map((p, i) => <button key={i} className={i === photo ? 'on' : ''} onClick={() => setPhoto(i)}><img src={p} alt="" /></button>)}</div>}
        </div>
        <div className="detail-head">
          <span className="sc-verified static"><ShieldCheck size={14} />{t('verifiedSpace')}</span>
          <h1>{L(s.name)}</h1>
          <p className="muted row gap"><MapPin size={15} />{L(s.city)} · {t(`e_${s.emirate}` as TKey)}<RatingBadge rating={s.rating} count={s.reviews} /></p>
          <div className="kv-row">
            <div><span>{t('area')}</span><b>{num(s.totalArea)} {t('m2')}</b></div>
            <div><span>{t('plotsSel')}</span><b>{num(s.plots.length)}</b></div>
            <div><span>{t('available')}</span><b>{num(free)}</b></div>
          </div>
          {owner && <div className="owner-row"><Avatar name={owner.name} hue={40} /><div><small className="muted">{t('owner')}</small><b>{owner.name}</b></div>{owner.verified && <ShieldCheck size={16} className="leaf-t" />}</div>}
        </div>
      </div>

      <div className="detail-grid">
        <div>
          <section className="panel">
            <div className="panel-head"><h2>{t('pickPlots')}</h2><span className="muted"><Ruler size={14} /> {num(s.plots[0]?.area ?? 0)} {t('m2')} / {t('plotSize')}</span></div>
            <div className="plotmap"><FieldArt space={s} interactive labels selected={sel} onToggle={toggle} /></div>
            <div className="legend">
              <span><i className="lg-av" />{t('available')}</span>
              <span><i className="lg-sel" />{t('selected')}</span>
              <span><i className="lg-res" />{t('reserved')}</span>
              <span><i className="lg-rent" />{t('rented')}</span>
            </div>
            <div className="plot-chips">
              {s.plots.map((p) => (
                <button key={p.id} disabled={p.status !== 'available'} className={`pchip ${sel.includes(p.id) ? 'on' : ''} st-${p.status}`} onClick={() => toggle(p)}>
                  <b dir="ltr">{p.label}</b><small>{money(p.price)}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>{t('aboutSpace')}</h2>
            <p className="prose">{L(s.description)}</p>
            <h3 className="sub">{t('facilities')}</h3>
            <FacChips list={s.facilities} />
          </section>
          <section className="panel" id="reviews">
            <h2>{t('reviews')}</h2>
            {!!s.reviews && <div className="reviews-head"><span className="big-rate">{s.rating.toFixed(1)}</span><Stars value={s.rating} size={18} /><span className="muted">{num(s.reviews)} {t('reviews')}</span></div>}
            <ReviewList empty reviews={db.reviews.filter((r) => r.about === 'space' && r.toId === s.id && !r.hidden)} />
          </section>
        </div>

        <aside className="book-card">
          <h2>{t('rentalPeriod')}</h2>
          <div className="months">
            {[1, 3, 6, 12].map((m) => <button key={m} className={months === m ? 'on' : ''} onClick={() => setMonths(m)}><b>{num(m)}</b><small>{m === 1 ? t('month') : t('months')}</small></button>)}
          </div>
          <input type="range" min={1} max={12} value={months} onChange={(e) => setMonths(+e.target.value)} aria-label={t('rentalPeriod')} />
          <label className="fld"><span className="fld-l">{t('startDate')}</span><input type="date" value={start} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setStart(e.target.value)} /></label>
          <div className="receipt">
            <div><span>{t('plotsSel')}</span><b dir="ltr">{plots.map((p) => p.label).join(' · ') || '—'}</b></div>
            <div><span>{t('monthly')}</span><b>{money(monthly)}</b></div>
            <div><span>{t('rentalPeriod')}</span><b>{num(months)} {months === 1 ? t('month') : t('months')}</b></div>
            <div className="tot"><span>{t('total')}</span><b>{money(monthly * months)}</b></div>
          </div>
          <button className={`btn gold big full ${busy ? 'loading' : ''}`} onClick={book} disabled={busy || (!!me && !sel.length)}>{me ? t('requestBooking') : t('signInToBook')}</button>
          {!sel.length && <p className="muted small center">{t('selectPlotFirst')}</p>}
          {standalone && !me && <Link to="/auth" className="link-btn center">{t('signIn')}</Link>}
        </aside>
      </div>
    </div>
  );
}
