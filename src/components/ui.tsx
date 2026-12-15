import { Component, createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useI18n, type TKey } from '../i18n';
import type { BookingStatus, ListingStatus } from '../types';
import { reportError } from '../monitoring';

/* ---------- toast ---------- */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const push = (msg: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
  };
  const { t } = useI18n();
  // API errors from the store arrive as events; show them in the user's language.
  useEffect(() => {
    const onErr = (e: Event) => {
      const key = `err_${(e as CustomEvent).detail?.code}` as TKey;
      const msg = t(key);
      push(msg === key ? t('err_generic') : msg);
    };
    window.addEventListener('waab:error', onErr);
    return () => window.removeEventListener('waab:error', onErr);
  }, [t]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((i) => <div key={i.id} className="toast"><span className="seed-dot" />{i.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------- error boundary: a crash in one page never blanks the app ---------- */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback: (reset: () => void) => ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  componentDidCatch(error: unknown) { console.error('UI error', error); reportError(error); }
  render() { return this.state.err ? this.props.fallback(() => this.setState({ err: false })) : this.props.children; }
}

export function FullScreen({ children }: { children: ReactNode }) {
  return <div className="fullscreen"><Logo size={52} />{children}</div>;
}

/* ---------- modal ---------- */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <header><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="close"><X size={18} /></button></header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------- badges ---------- */
const bookingTone: Record<BookingStatus, string> = { requested: 'gold', approved: 'sky', rejected: 'clay', signed: 'gold', active: 'leaf', completed: 'mute', cancelled: 'mute' };
export function StatusBadge({ s }: { s: BookingStatus }) {
  const { t } = useI18n();
  return <span className={`badge ${bookingTone[s]}`}>{t(`s_${s}` as TKey)}</span>;
}
const listingTone: Record<ListingStatus, string> = { pending: 'gold', published: 'leaf', rejected: 'clay' };
export function ListingBadge({ s }: { s: ListingStatus }) {
  const { t } = useI18n();
  return <span className={`badge ${listingTone[s]}`}>{t(`l_${s}` as TKey)}</span>;
}

/* ---------- stat ---------- */
export function Stat({ label, value, hint, icon, tone }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: 'dark' | 'gold' }) {
  return (
    <div className={`stat ${tone ?? ''}`}>
      <div className="stat-top"><span>{label}</span>{icon}</div>
      <div className="stat-val">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return <div className="empty">{icon ?? <SproutGlyph />}<p>{children}</p></div>;
}

export function SproutGlyph({ size = 46 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="sprout">
      <path d="M24 44V22" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 26c0-8-6-13-15-13 0 8 6 13 15 13Z" fill="currentColor" opacity=".55" />
      <path d="M24 22c0-9 7-15 17-15 0 9-7 15-17 15Z" fill="currentColor" />
      <path d="M10 44h28" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity=".4" />
    </svg>
  );
}

/** Logo mark: a leaf cut by furrows */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs><clipPath id="lg"><path d="M20 4C30 4 36 12 36 22c0 8-7 14-16 14S4 30 4 22C4 12 10 4 20 4Z" /></clipPath></defs>
      <path d="M20 4C30 4 36 12 36 22c0 8-7 14-16 14S4 30 4 22C4 12 10 4 20 4Z" fill="#c9b458" />
      <g clipPath="url(#lg)" stroke="#5f6b3a" strokeWidth="2.4">
        {[10, 16, 22, 28, 34].map((y) => <path key={y} d={`M0 ${y + 6} L40 ${y - 6}`} />)}
      </g>
      <path d="M20 36V18" stroke="#1e2a14" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({ name, hue = 80, size = 38 }: { name: string; hue?: number; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('');
  return <span className="avatar" style={{ width: size, height: size, background: `hsl(${hue} 30% 32%)`, fontSize: size * 0.38 }}>{initials}</span>;
}

/* ---------- charts (dependency-free) ---------- */
export function Bars({ data, format }: { data: { label: string; value: number; sub?: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars">
      {data.map((d, i) => (
        <div className="bar-col" key={i} title={format ? format(d.value) : String(d.value)}>
          <div className="bar-val">{format ? format(d.value) : d.value}</div>
          <div className="bar-track">
            <div className="bar" style={{ height: `${(d.value / max) * 100}%`, animationDelay: `${i * 60}ms` }}>
              {d.sub !== undefined && <div className="bar-sub" style={{ height: `${(d.sub / Math.max(1, d.value)) * 100}%` }} />}
            </div>
          </div>
          <div className="bar-label">{d.label}</div>
        </div>
      ))}
    </div>
  );
}

/** Growth ring: rental progress as a tree ring, crop stage marks around it. */
export function GrowthRing({ pct, size = 180, children }: { pct: number; size?: number; children?: ReactNode }) {
  const r = size / 2 - 14, C = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        {[0.55, 0.7, 0.85].map((k) => <circle key={k} cx={size / 2} cy={size / 2} r={r * k} fill="none" stroke="currentColor" opacity=".08" strokeWidth="1" />)}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" opacity=".12" strokeWidth="10" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--gold)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${C * Math.min(1, Math.max(0, pct))} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} className="ring-arc" />
        {Array.from({ length: 6 }).map((_, i) => {
          const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
          return <circle key={i} cx={size / 2 + Math.cos(a) * r} cy={size / 2 + Math.sin(a) * r} r="3" fill={i / 6 <= pct ? 'var(--ink)' : 'var(--cream)'} stroke="var(--ink)" strokeWidth="1" />;
        })}
      </svg>
      <div className="ring-inner">{children}</div>
    </div>
  );
}

/* ---------- signature pad ---------- */
export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const dirty = useRef(false);
  const { t } = useI18n();
  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio; c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d')!;
    ctx.scale(ratio, ratio); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1e2a14';
  }, []);
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  return (
    <div className="sigpad">
      <canvas
        ref={ref}
        onPointerDown={(e) => { drawing.current = true; ref.current!.setPointerCapture(e.pointerId); const [x, y] = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.beginPath(); ctx.moveTo(x, y); }}
        onPointerMove={(e) => { if (!drawing.current) return; const [x, y] = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.lineTo(x, y); ctx.stroke(); dirty.current = true; }}
        onPointerUp={() => { drawing.current = false; if (dirty.current) onChange(ref.current!.toDataURL()); }}
      />
      <span className="sig-hint">{t('signHere')}</span>
      <button type="button" className="link-btn sig-clear" onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); dirty.current = false; onChange(null); }}>{t('clearSig')}</button>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="fld"><span className="fld-l">{label}</span>{children}{hint && <span className="fld-h">{hint}</span>}</label>;
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => <button key={o.v} role="tab" aria-selected={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}
