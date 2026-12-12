import { Droplets, Zap, Shovel, Warehouse, Wrench, Umbrella, Waves, Car } from 'lucide-react';
import type { Facility, Emirate } from '../types';
import { useI18n, type TKey } from '../i18n';

export const FACILITIES: Facility[] = ['water', 'electricity', 'soil', 'greenhouse', 'tools', 'shade', 'irrigation', 'parking'];
export const EMIRATES: Emirate[] = ['abudhabi', 'dubai', 'sharjah', 'ajman', 'uaq', 'rak', 'fujairah'];

const ICONS: Record<Facility, typeof Droplets> = { water: Droplets, electricity: Zap, soil: Shovel, greenhouse: Warehouse, tools: Wrench, shade: Umbrella, irrigation: Waves, parking: Car };

export function FacIcon({ f, size = 16 }: { f: Facility; size?: number }) {
  const I = ICONS[f];
  return <I size={size} />;
}

export function FacChips({ list, max }: { list: Facility[]; max?: number }) {
  const { t } = useI18n();
  const shown = max ? list.slice(0, max) : list;
  return (
    <div className="fac-chips">
      {shown.map((f) => <span key={f} className="fac" title={t(`f_${f}` as TKey)}><FacIcon f={f} size={14} />{!max && t(`f_${f}` as TKey)}</span>)}
      {max && list.length > max && <span className="fac more">+{list.length - max}</span>}
    </div>
  );
}
