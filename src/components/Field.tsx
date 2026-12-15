import { useId, useMemo } from 'react';
import type { Plot, Space } from '../types';
import { useI18n, type TKey } from '../i18n';

/*
 * The signature visual of Wa'ab: every space is drawn as an aerial field,
 * generated from its real plot grid. The same drawing is the cover image
 * (when the owner has no photos) and the interactive plot map for booking.
 */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GREENS = ['#6f8a3a', '#7d9944', '#5f7a33', '#8aa650', '#748f3d', '#56702e'];
const EARTH = ['#b89a6a', '#a8865a', '#c2a676'];

interface Props {
  space: Pick<Space, 'cols' | 'rows' | 'plots' | 'seed'>;
  interactive?: boolean;
  selected?: string[];
  onToggle?: (p: Plot) => void;
  labels?: boolean;
  className?: string;
  disabledIds?: string[]; // editor: plots switched off
  onCell?: (index: number) => void; // editor mode
  editor?: boolean;
}

export function FieldArt({ space, interactive, selected = [], onToggle, labels, className, editor, onCell, disabledIds = [] }: Props) {
  const uid = useId().replace(/:/g, '');
  const { t } = useI18n();
  const W = 400, H = 260;
  const { cols, rows, seed } = space;
  const geo = useMemo(() => {
    const r = rng(seed * 7 + cols * 13 + rows);
    const padX = 34, top = 46, bottom = 26;
    const gap = 7;
    const cw = (W - padX * 2 - gap * (cols - 1)) / cols;
    const ch = (H - top - bottom - gap * (rows - 1)) / rows;
    const cells = Array.from({ length: cols * rows }, (_, i) => {
      const c = i % cols, rr = Math.floor(i / cols);
      return {
        i, x: padX + c * (cw + gap), y: top + rr * (ch + gap), w: cw, h: ch,
        angle: [0, 90, 0, 35, 90, -30][Math.floor(r() * 6)],
        green: GREENS[Math.floor(r() * GREENS.length)],
        earth: EARTH[Math.floor(r() * EARTH.length)],
        dens: 3 + Math.floor(r() * 3),
      };
    });
    const trees = Array.from({ length: 22 }, (_, i) => ({ x: 14 + i * 18 + r() * 6, y: 22 + r() * 8, s: 5 + r() * 4 }));
    const scrub = Array.from({ length: 40 }, () => ({ x: r() * W, y: r() * H, s: 0.8 + r() * 1.8 }));
    const canalFlip = r() > 0.5;
    return { cells, trees, scrub, canalFlip };
  }, [cols, rows, seed]);

  const byIndex = new Map<number, Plot>();
  space.plots.forEach((p) => byIndex.set(Number(p.id.slice(1)), p));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`field ${className ?? ''}`} role={interactive ? 'group' : 'img'} aria-label={`${t('fieldMap')}${'plots' in space && space.plots?.length ? ` · ${space.plots.filter((p) => p.status === 'available').length}/${space.plots.length} ${t('available')}` : ''}`}>
      <defs>
        <radialGradient id={`sun${uid}`} cx="80%" cy="0%" r="90%">
          <stop offset="0%" stopColor="#fff3c4" stopOpacity=".55" />
          <stop offset="60%" stopColor="#fff3c4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`vig${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#1d2614" stopOpacity=".35" />
        </linearGradient>
        <pattern id={`hatch${uid}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#d8c36a" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#b49a3a" strokeWidth="2.4" />
        </pattern>
        {geo.cells.map((c) => (
          <pattern key={c.i} id={`rows${uid}${c.i}`} width={c.dens + 3} height="8" patternUnits="userSpaceOnUse" patternTransform={`rotate(${c.angle})`}>
            <rect width={c.dens + 3} height="8" fill={c.green} />
            <rect width={c.dens * 0.55} height="8" fill="#000" opacity=".16" />
          </pattern>
        ))}
      </defs>

      <rect width={W} height={H} fill="#cdb88c" />
      {geo.scrub.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.s} fill="#9c8559" opacity=".35" />)}
      {/* canal */}
      <path d={geo.canalFlip ? `M ${W - 12} 0 C ${W - 30} 90, ${W - 2} 160, ${W - 20} ${H}` : `M 12 0 C 30 90, 2 160, 20 ${H}`} stroke="#4d7a6a" strokeWidth="6" fill="none" opacity=".85" />
      <path d={geo.canalFlip ? `M ${W - 12} 0 C ${W - 30} 90, ${W - 2} 160, ${W - 20} ${H}` : `M 12 0 C 30 90, 2 160, 20 ${H}`} stroke="#9cc3b0" strokeWidth="1.5" fill="none" opacity=".6" />
      {/* tree line */}
      {geo.trees.map((t, i) => <circle key={i} cx={t.x} cy={t.y} r={t.s} fill="#3f5a26" stroke="#2c4119" strokeWidth=".8" />)}

      {geo.cells.map((c) => {
        const plot = byIndex.get(c.i);
        const off = editor ? disabledIds.includes(`p${c.i}`) : !plot;
        const sel = plot && selected.includes(plot.id);
        const status = plot?.status;
        let fill = `url(#rows${uid}${c.i})`;
        if (off) fill = c.earth;
        else if (status === 'reserved') fill = `url(#hatch${uid})`;
        const clickable = (interactive && plot && status === 'available') || editor;
        const handle = () => {
          if (editor) onCell?.(c.i);
          else if (clickable && plot) onToggle?.(plot);
        };
        return (
          <g
            key={c.i}
            className={`plot ${clickable ? 'is-click' : ''} ${sel ? 'is-sel' : ''} st-${off ? 'off' : status}`}
            onClick={handle}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), handle())}
            tabIndex={clickable ? 0 : -1}
            role={clickable ? 'button' : interactive && plot ? 'img' : undefined}
            aria-pressed={clickable ? !!sel : undefined}
            aria-label={plot && (clickable || interactive) ? `${plot.label} ${t((status === "available" ? "available" : status === "reserved" ? "reserved" : "rented") as TKey)}` : undefined}
          >
            <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="3" fill={fill} />
            {status === 'rented' && !off && <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="3" fill="#1f3312" opacity=".38" />}
            {off && <rect x={c.x} y={c.y} width={c.w} height={c.h} rx="3" fill="none" stroke="#8e7448" strokeDasharray="3 3" />}
            <rect className="plot-ring" x={c.x - 2} y={c.y - 2} width={c.w + 4} height={c.h + 4} rx="5" fill="none" />
            {labels && plot && !off && (
              <g pointerEvents="none">
                <rect x={c.x + 5} y={c.y + 5} width={Math.min(30, c.w - 10)} height="14" rx="7" fill="#11180c" opacity=".62" />
                <text x={c.x + 5 + Math.min(30, c.w - 10) / 2} y={c.y + 15} textAnchor="middle" fontSize="9" fontWeight="700" fill="#f4f0de" style={{ direction: 'ltr' }}>{plot.label}</text>
              </g>
            )}
            {sel && (
              <g pointerEvents="none">
                <circle cx={c.x + c.w / 2} cy={c.y + c.h / 2} r="11" fill="#f2d65c" />
                <path d={`M ${c.x + c.w / 2 - 5} ${c.y + c.h / 2} l 3.5 3.5 l 6.5 -7`} stroke="#1f2a12" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            {status === 'rented' && labels && !off && (
              <path pointerEvents="none" transform={`translate(${c.x + c.w - 17} ${c.y + 6})`} d="M3 6V4a3 3 0 0 1 6 0v2 M1.5 6h9v6h-9z" stroke="#f4f0de" strokeWidth="1.3" fill="none" />
            )}
          </g>
        );
      })}
      <rect width={W} height={H} fill={`url(#sun${uid})`} pointerEvents="none" />
      <rect width={W} height={H} fill={`url(#vig${uid})`} pointerEvents="none" />
    </svg>
  );
}

/** Cover image: an uploaded photo if any, otherwise the aerial render. */
export function Cover({ space, className }: { space: Space; className?: string }) {
  if (space.photos[0]) return <img src={space.photos[0]} alt="" className={`cover-img ${className ?? ''}`} />;
  return <FieldArt space={space} className={className} />;
}

/** Decorative field used when there is no published space to show yet (empty database). */
export const PLACEHOLDER_FIELD = {
  cols: 5, rows: 3, seed: 7,
  plots: Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, label: '', area: 100, price: 0, status: (i % 4 === 0 ? 'rented' : 'available') as Plot['status'] })),
};
