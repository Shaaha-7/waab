import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ShieldCheck, LayoutGrid, MapPin, Sprout, Tractor } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store';
import { FieldArt, PLACEHOLDER_FIELD } from '../components/Field';
import { Logo } from '../components/ui';
import { LangSwitch } from '../components/Shell';
import { homeFor } from '../App';
import { CountUp, Reveal, usePointerVars } from '../components/motion';

function skyFor(h: number) {
  if (h < 6) return 'night';
  if (h < 10) return 'dawn';
  if (h < 16) return 'noon';
  if (h < 19) return 'dusk';
  return 'night';
}

export default function Landing() {
  const { t, dir, num, L, money } = useI18n();
  const { db, me } = useStore();
  const nav = useNavigate();
  const fieldRef = useRef<HTMLDivElement>(null);
  usePointerVars(fieldRef);
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const live = db.spaces.filter((s) => s.status === 'published');
  const open = live.reduce((a, s) => a + s.plots.filter((p) => p.status === 'available').length, 0);
  const hero = db.spaces.find((s) => s.id === 's-ghaf') ?? live[0];
  const go = (role: 'grower' | 'owner') => (me ? nav(homeFor(me.role)) : nav(`/auth?mode=signup&role=${role}`));

  return (
    <div className={`landing sky-${skyFor(new Date().getHours())}`}>
      <header className="land-nav">
        <Link to="/" className="brand"><Logo /><span className="brand-word" translate="no">{t('brand')}</span></Link>
        <div className="land-nav-r">
          <LangSwitch />
          {me ? <Link className="btn ghost" to={homeFor(me.role)}>{t('dashboard')}</Link> : <Link className="btn ghost" to="/auth">{t('signIn')}</Link>}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="seed-dot" />{t('byline')}</div>
          <h1>
            <span>{t('heroA')}</span>
            <em>{t('heroB')}</em>
          </h1>
          <p className="lead">{t('heroSub')}</p>
          <div className="hero-cta">
            <button className="btn gold big" onClick={() => go('grower')}><Sprout size={19} />{t('iWantToGrow')}</button>
            <button className="btn line big" onClick={() => go('owner')}><Tractor size={19} />{t('iHaveLand')}</button>
          </div>
          <div className="wordmark" aria-hidden translate="no"><span className="wm-en">Wa'ab</span><span className="wm-ar">وَعْب</span></div>
        </div>

        <div className="hero-field" ref={fieldRef}>
          <div className="hero-frame">
            <FieldArt space={hero ?? PLACEHOLDER_FIELD} labels className="grow-in" />
            {hero && <div className="hud hud-a"><MapPin size={14} />{L(hero.city)} · {t(`e_${hero.emirate}`)}</div>}
            <div className="hud hud-b"><span className="live-dot" />{t('liveField')} · <b>{num(open)}</b> {t('plotsOpen')}</div>
            {live.length > 0 && <div className="hud hud-c">{t('from')} <b>{money(Math.min(...live.flatMap((s) => s.plots.map((p) => p.price))))}</b>{t('perMonth')}</div>}
          </div>
          <div className="compass" aria-hidden>N</div>
        </div>
      </section>

      <section className="stats-band">
        <div className="furrow-bg" aria-hidden />
        <div className="stat-big"><b><CountUp value="~90%" /></b><span>{t('stat1')}</span></div>
        <div className="stat-big"><b><CountUp value="38,000+" /></b><span>{t('stat2')}</span></div>
        <div className="stat-big"><b><CountUp value="~20%" /></b><span>{t('stat3')}</span></div>
      </section>

      <section className="how">
        <h2>{t('howTitle')}</h2>
        <div className="canal">
          <svg viewBox="0 0 1000 120" preserveAspectRatio="none" className="canal-line" aria-hidden>
            <path d="M0 60 C 150 10, 250 110, 400 60 S 650 10, 800 60 S 950 100, 1000 60" />
          </svg>
          {(['how1', 'how2', 'how3', 'how4'] as const).map((k, i) => (
            <div key={k} className="how-step" style={{ animationDelay: `${i * 120}ms` }}>
              <span className="how-n">{num(i + 1)}</span>
              <p>{t(k)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="why">
        <h2>{t('whyTitle')}</h2>
        <div className="why-grid">
          <Reveal as="article"><ShieldCheck size={28} /><h3>{t('why1t')}</h3><p>{t('why1')}</p></Reveal>
          <Reveal as="article" className="dark" delay={120}><LayoutGrid size={28} /><h3>{t('why2t')}</h3><p>{t('why2')}</p></Reveal>
          <Reveal as="article" delay={240}><MapPin size={28} /><h3>{t('why3t')}</h3><p>{t('why3')}</p></Reveal>
        </div>
      </section>

      <section className="split-cta">
        <button className="cta-card grow" onClick={() => go('grower')}>
          <Sprout size={34} /><h3>{t('iWantToGrow')}</h3><p>{t('roleGrowerDesc')}</p><Arrow className="cta-arrow" />
        </button>
        <button className="cta-card own" onClick={() => go('owner')}>
          <Tractor size={34} /><h3>{t('iHaveLand')}</h3><p>{t('roleOwnerDesc')}</p><Arrow className="cta-arrow" />
        </button>
      </section>

      <footer className="land-foot">
        <Logo size={28} /><span>{t('tagline')}</span><span className="muted">© 2026 · {t('byline')}</span>
      </footer>
    </div>
  );
}
