import { useI18n } from '../i18n';
import type { Space } from '../types';

/* Stylised UAE outline (illustrative, not survey-accurate). */
const OUTLINE: [number, number][] = [
  [51.58, 24.25], [51.9, 24.02], [52.3, 24.0], [52.6, 24.2], [53.0, 24.12], [53.6, 24.06], [54.1, 24.15], [54.45, 24.35], [54.65, 24.6],
  [55.0, 24.95], [55.3, 25.25], [55.52, 25.47], [55.8, 25.68], [56.0, 25.9], [56.08, 26.06], [56.18, 25.98], [56.16, 25.7],
  [56.36, 25.62], [56.37, 25.3], [56.35, 24.98], [56.08, 24.9], [55.98, 24.6], [55.82, 24.3], [55.97, 24.05], [55.55, 23.9],
  [55.48, 23.45], [55.2, 22.72], [52.6, 22.94], [51.6, 24.0],
];

const X = (lng: number) => ((lng - 51.3) / 5.4) * 540;
const Y = (lat: number) => ((26.3 - lat) / 3.9) * 390;

export function UaeMap({ spaces, active, onPick, pin, onPin }: { spaces: Space[]; active?: string; onPick?: (s: Space) => void; pin?: { lat: number; lng: number }; onPin?: (p: { lat: number; lng: number }) => void }) {
  const { L, money, t } = useI18n();
  const d = 'M' + OUTLINE.map(([lng, lat]) => `${X(lng).toFixed(1)} ${Y(lat).toFixed(1)}`).join(' L ') + ' Z';
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onPin) return;
    const svg = e.currentTarget, pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    onPin({ lng: +(51.3 + (p.x / 540) * 5.4).toFixed(3), lat: +(26.3 - (p.y / 390) * 3.9).toFixed(3) });
  };
  return (
    <svg viewBox="0 0 540 390" className={`uae-map ${onPin ? 'pinnable' : ''}`} onClick={click}>
      <defs>
        <pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.3" fill="currentColor" opacity=".35" /></pattern>
        <pattern id="sea" width="14" height="6" patternUnits="userSpaceOnUse"><path d="M0 3 q3.5 -3 7 0 t7 0" stroke="currentColor" fill="none" opacity=".12" /></pattern>
      </defs>
      <rect width="540" height="390" fill="url(#sea)" />
      <path d={d} fill="url(#dots)" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.2" strokeLinejoin="round" />
      {spaces.map((s) => {
        const free = s.plots.filter((p) => p.status === 'available').length;
        const on = active === s.id;
        return (
          <g key={s.id} transform={`translate(${X(s.lng)} ${Y(s.lat)})`} className={`map-pin ${on ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); onPick?.(s); }} role="button" tabIndex={0} aria-label={on ? `${L(s.name)} · ${money(Math.min(...s.plots.map((p) => p.price)))}` : `${L(s.name)} · ${free} ${t('available')}`}>
            <circle r={on ? 22 : 15} className="pin-pulse" />
            <circle r={on ? 9 : 7} className="pin-dot" />
            {on && (
              <g transform="translate(0 -30)">
                <rect x="-70" y="-22" width="140" height="34" rx="17" className="pin-tip" />
                <text y="-1" textAnchor="middle" className="pin-txt">{L(s.name)} · {money(Math.min(...s.plots.map((p) => p.price)))}</text>
              </g>
            )}
            {!on && free > 0 && <text y="4" textAnchor="middle" className="pin-n">{free}</text>}
          </g>
        );
      })}
      {pin && (
        <g transform={`translate(${X(pin.lng)} ${Y(pin.lat)})`} className="map-pin on">
          <circle r="20" className="pin-pulse" /><circle r="8" className="pin-dot" />
        </g>
      )}
    </svg>
  );
}
