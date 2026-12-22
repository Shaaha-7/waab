import { useEffect, useRef, useState, type RefObject } from 'react';

/** True when the visitor asked the OS for less motion. Every effect below backs off for them. */
export function useReducedMotion() {
  const q = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia(q);
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

/**
 * Pointer-follow: writes --mx/--my (0..1, pointer position) and --rx/--ry (-1..1, from centre)
 * on the element, so CSS can tilt, shift or light it. Mouse and pen only; resets on leave.
 */
export function usePointerVars<T extends HTMLElement>(ref: RefObject<T>) {
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let frame = 0;
    const set = (mx: number, my: number) => {
      el.style.setProperty('--mx', mx.toFixed(3));
      el.style.setProperty('--my', my.toFixed(3));
      el.style.setProperty('--rx', ((mx - 0.5) * 2).toFixed(3));
      el.style.setProperty('--ry', ((my - 0.5) * 2).toFixed(3));
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
      });
    };
    const leave = () => { cancelAnimationFrame(frame); set(0.5, 0.5); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => { cancelAnimationFrame(frame); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
  }, [ref, reduced]);
}

/** Becomes true the first time the element scrolls into view (and stays true). */
export function useInView<T extends Element>(ref: RefObject<T>, threshold = 0.25) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen, threshold]);
  return seen;
}

/** Adds the class "in" to the element when it scrolls into view, for CSS reveal animations. */
export function Reveal({ as: Tag = 'div', className = '', delay = 0, children }: { as?: 'div' | 'article'; className?: string; delay?: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, 0.15);
  return <Tag ref={ref} className={`reveal ${seen ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

/**
 * Counts a figure such as "~90%" or "38,000+" up from zero when it scrolls into view.
 * Screen readers get the final text straight away; the moving digits are hidden from them.
 */
export function CountUp({ value, ms = 1400 }: { value: string; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, 0.5);
  const reduced = useReducedMotion();
  const m = value.match(/^(\D*)([\d,]+)(.*)$/);
  const target = m ? Number(m[2].replace(/,/g, '')) : 0;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!m || !seen) return;
    if (reduced) { setN(target); return; }
    let frame = 0; const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [seen, reduced, target, ms]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return <>{value}</>;
  const grouped = m[2].includes(',') ? n.toLocaleString('en-US') : String(n);
  return (
    <span ref={ref} className="count-up">
      <span className="sr-only">{value}</span>
      <span aria-hidden>{m[1]}{grouped}{m[3]}</span>
    </span>
  );
}
