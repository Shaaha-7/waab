import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Sprout, Tractor, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n';
import { useStore } from '../store';
import { FieldArt, PLACEHOLDER_FIELD } from '../components/Field';
import { Field, Logo, useToast } from '../components/ui';
import { LangSwitch } from '../components/Shell';
import { homeFor } from '../App';
import type { Role } from '../types';

export default function Auth() {
  const { t, L } = useI18n();
  const { actions, db, flags } = useStore();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState<'signin' | 'signup'>(sp.get('mode') === 'signup' ? 'signup' : 'signin');
  const [role, setRole] = useState<Role>((sp.get('role') as Role) || 'grower');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  // Only follow internal app paths ("/grow/..."), never "//host", "/\\host" or full URLs.
  const rawNext = sp.get('next');
  const next = rawNext && /^\/(?![\/\\])[\w\-/]*$/.test(rawNext) ? rawNext : null;

  const done = (r: Role) => nav(next || homeFor(r));
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const u = mode === 'signin'
      ? await actions.login(f.email, f.password)
      : await actions.register({ name: f.name, email: f.email, phone: f.phone, role, password: f.password });
    setBusy(false);
    if (u) done(u.role);
  };
  // Demo accounts exist only when the server seeded demo data (never in production).
  const demo = async (email: string) => { const u = await actions.login(email, 'waab-demo-2026'); if (u) done(u.role); };
  const art = db.spaces[2] ?? db.spaces[0];

  return (
    <div className="auth">
      <div className="auth-art">
        <FieldArt space={art ?? PLACEHOLDER_FIELD} className="grow-in" />
        <div className="auth-quote">
          <Logo size={44} />
          <h2>{t('tagline')}</h2>
          {art && <p>{L(art.name)} · {L(art.city)}</p>}
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-top"><Link to="/" className="brand"><Logo size={30} /><span className="brand-word" translate="no">{t('brand')}</span></Link><LangSwitch /></div>
        <form onSubmit={submit} className="auth-form">
          <h1>{mode === 'signin' ? t('welcomeBack') : t('joinWaab')}</h1>
          {mode === 'signup' && (
            <>
              <span className="fld-l">{t('iAm')}</span>
              <div className="role-pick">
                <button type="button" className={role === 'grower' ? 'on' : ''} onClick={() => setRole('grower')}><Sprout /><b>{t('roleGrower')}</b><small>{t('roleGrowerDesc')}</small></button>
                <button type="button" className={role === 'owner' ? 'on' : ''} onClick={() => setRole('owner')}><Tractor /><b>{t('roleOwner')}</b><small>{t('roleOwnerDesc')}</small></button>
              </div>
              <Field label={t('name')}><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
              <Field label={t('phone')}><input required type="tel" dir="ltr" placeholder="+971" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            </>
          )}
          <Field label={t('email')}><input required type="email" dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label={t('password')}><input required type="password" dir="ltr" minLength={mode === 'signup' ? 8 : 1} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <button className={`btn gold big full ${busy ? 'loading' : ''}`} disabled={busy}>{mode === 'signin' ? t('signIn') : t('signUp')}</button>
          <p className="muted center">
            {mode === 'signin' ? t('noAccount') : t('haveAccount')}{' '}
            <button type="button" className="link-btn" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>{mode === 'signin' ? t('signUp') : t('signIn')}</button>
          </p>
        </form>
        {flags.has('demo') && <div className="demo-box">
          <span className="fld-l">{t('demoAccounts')}</span>
          <div className="demo-row">
            <button onClick={() => demo('maryam@waab.ae')}><Sprout size={16} />{t('roleGrower')}</button>
            <button onClick={() => demo('abdulla@waab.ae')}><Tractor size={16} />{t('roleOwner')}</button>
            <button onClick={() => demo('team@waab.ae')}><ShieldCheck size={16} />{t('roleAdmin')}</button>
          </div>
        </div>}
      </div>
    </div>
  );
}
