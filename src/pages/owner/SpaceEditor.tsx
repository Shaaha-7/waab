import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, ImagePlus, Trash2 } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { makePlots, newId, useStore } from '../../store';
import { FieldArt } from '../../components/Field';
import { UaeMap } from '../../components/UaeMap';
import { EMIRATES, FACILITIES, FacIcon } from '../../components/facilities';
import { Field, useToast } from '../../components/ui';
import type { Space } from '../../types';

function shrink(file: File): Promise<string> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.72));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  });
}

const STEPS = ['step1', 'step2', 'step3', 'step4', 'step5'] as const;

export default function SpaceEditor() {
  const { id } = useParams();
  const { t, num, money } = useI18n();
  const { db, me, actions } = useStore();
  const nav = useNavigate();
  const toast = useToast();
  const existing = db.spaces.find((s) => s.id === id && s.ownerId === me!.id);
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Space>(() => existing ? structuredClone(existing) : {
    id: 's-' + newId(), ownerId: me!.id, name: { ar: '', en: '' }, description: { ar: '', en: '' }, emirate: 'abudhabi', city: { ar: '', en: '' },
    lat: 24.3, lng: 54.9, totalArea: 1200, cols: 4, rows: 2, plots: [], facilities: ['water'], photos: [], seed: Math.floor(Math.random() * 999),
    status: 'pending', rating: 0, created: new Date().toISOString(),
  });
  const [price, setPrice] = useState(existing?.plots[0]?.price ?? 150);
  const [off, setOff] = useState<string[]>(() => {
    if (!existing) return [];
    const have = new Set(existing.plots.map((p) => p.id));
    return Array.from({ length: existing.cols * existing.rows }, (_, i) => `p${i}`).filter((x) => !have.has(x));
  });

  const cells = d.cols * d.rows;
  const plotArea = Math.floor(d.totalArea / cells);
  const preview: Space = { ...d, plots: makePlots(d.cols, d.rows, plotArea, price) };
  const set = <K extends keyof Space>(k: K, v: Space[K]) => setD((x) => ({ ...x, [k]: v }));

  const valid = [
    d.name.ar.trim() && d.name.en.trim(),
    d.city.ar.trim() && d.city.en.trim(),
    true,
    cells - off.length > 0 && price > 0 && d.totalArea > 0,
    d.facilities.length > 0,
  ];

  const submit = () => {
    const fresh = makePlots(d.cols, d.rows, plotArea, price, off.map((x) => +x.slice(1)));
    const plots = fresh.map((p) => ({ ...p, status: existing?.plots.find((o) => o.id === p.id)?.status ?? 'available' }));
    actions.saveSpace({ ...d, plots, totalArea: d.totalArea });
    toast(t('submitted'));
    nav('/own/spaces');
  };

  return (
    <div className="editor">
      <h1 className="page-title">{existing ? t('editSpace') : t('addSpace')}</h1>
      {existing?.reviewNote && existing.status === 'rejected' && <div className="note-box"><b>{t('reviewNote')}:</b> {existing.reviewNote}</div>}
      <ol className="wizard">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>
            <button onClick={() => i <= step || valid.slice(0, i).every(Boolean) ? setStep(i) : undefined}><span>{i < step ? <Check size={14} /> : num(i + 1)}</span>{t(s)}</button>
          </li>
        ))}
      </ol>

      <div className="editor-grid">
        <section className="panel">
          {step === 0 && (
            <div className="form-grid">
              <Field label={t('nameAr')}><input dir="rtl" value={d.name.ar} onChange={(e) => set('name', { ...d.name, ar: e.target.value })} /></Field>
              <Field label={t('nameEn')}><input dir="ltr" value={d.name.en} onChange={(e) => set('name', { ...d.name, en: e.target.value })} /></Field>
              <Field label={t('descAr')}><textarea dir="rtl" rows={4} value={d.description.ar} onChange={(e) => set('description', { ...d.description, ar: e.target.value })} /></Field>
              <Field label={t('descEn')}><textarea dir="ltr" rows={4} value={d.description.en} onChange={(e) => set('description', { ...d.description, en: e.target.value })} /></Field>
            </div>
          )}
          {step === 1 && (
            <>
              <div className="form-grid three">
                <Field label={t('emirate')}>
                  <select value={d.emirate} onChange={(e) => set('emirate', e.target.value as Space['emirate'])}>{EMIRATES.map((e) => <option key={e} value={e}>{t(`e_${e}` as TKey)}</option>)}</select>
                </Field>
                <Field label={t('cityAr')}><input dir="rtl" value={d.city.ar} onChange={(e) => set('city', { ...d.city, ar: e.target.value })} /></Field>
                <Field label={t('cityEn')}><input dir="ltr" value={d.city.en} onChange={(e) => set('city', { ...d.city, en: e.target.value })} /></Field>
              </div>
              <p className="muted small">{t('pinHint')} · <span dir="ltr" className="mono">{d.lat}, {d.lng}</span></p>
              <div className="map-wrap"><UaeMap spaces={[]} pin={{ lat: d.lat, lng: d.lng }} onPin={(p) => setD((x) => ({ ...x, ...p }))} /></div>
            </>
          )}
          {step === 2 && (
            <>
              <p className="muted">{t('photosHint')}</p>
              <div className="photo-grid">
                {d.photos.map((p, i) => (
                  <div key={i} className="ph"><img src={p} alt="" /><button className="icon-btn" onClick={() => set('photos', d.photos.filter((_, j) => j !== i))} aria-label="remove"><Trash2 size={15} /></button></div>
                ))}
                {d.photos.length < 6 && (
                  <label className="ph add">
                    <ImagePlus size={26} /><span>{t('uploadPhotos')}</span>
                    <input type="file" accept="image/*" multiple hidden onChange={async (e) => {
                      const files = Array.from(e.target.files ?? []).slice(0, 6 - d.photos.length);
                      const urls = await Promise.all(files.map(shrink));
                      setD((x) => ({ ...x, photos: [...x.photos, ...urls] }));
                    }} />
                  </label>
                )}
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <div className="form-grid four">
                <Field label={t('totalArea')}><input type="number" min={10} value={d.totalArea} onChange={(e) => set('totalArea', Math.max(0, +e.target.value))} /></Field>
                <Field label={t('gridCols')}><input type="number" min={1} max={8} value={d.cols} onChange={(e) => { set('cols', Math.min(8, Math.max(1, +e.target.value))); setOff([]); }} /></Field>
                <Field label={t('gridRows')}><input type="number" min={1} max={5} value={d.rows} onChange={(e) => { set('rows', Math.min(5, Math.max(1, +e.target.value))); setOff([]); }} /></Field>
                <Field label={t('pricePerPlot')}><input type="number" min={1} value={price} onChange={(e) => setPrice(Math.max(0, +e.target.value))} /></Field>
              </div>
              <p className="muted small">{t('divideHint')}</p>
              <div className="plotmap editing">
                <FieldArt space={preview} editor labels disabledIds={off} onCell={(i) => setOff((o) => (o.includes(`p${i}`) ? o.filter((x) => x !== `p${i}`) : [...o, `p${i}`]))} />
              </div>
              <div className="kv-row">
                <div><span>{t('plotsSel')}</span><b>{num(cells - off.length)}</b></div>
                <div><span>{t('plotSize')}</span><b>{num(plotArea)} {t('m2')}</b></div>
                <div><span>{t('monthlyIncome')}</span><b>{money((cells - off.length) * price * 0.9)}</b></div>
              </div>
            </>
          )}
          {step === 4 && (
            <div className="fac-pick">
              {FACILITIES.map((f) => {
                const on = d.facilities.includes(f);
                return (
                  <button key={f} className={on ? 'on' : ''} onClick={() => set('facilities', on ? d.facilities.filter((x) => x !== f) : [...d.facilities, f])}>
                    <FacIcon f={f} size={24} /><span>{t(`f_${f}` as TKey)}</span>{on && <Check size={15} className="pm-check" />}
                  </button>
                );
              })}
            </div>
          )}

          <div className="wizard-nav">
            <button className="btn ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>{t('prev')}</button>
            {step < 4 ? <button className="btn gold" disabled={!valid[step]} onClick={() => setStep(step + 1)}>{t('next')}</button>
              : <button className="btn gold" disabled={!valid.every(Boolean)} onClick={submit}>{t('submitReview')}</button>}
          </div>
        </section>

        <aside className="editor-preview">
          {d.photos[0] ? <img src={d.photos[0]} alt="" className="cover-img" /> : <FieldArt space={{ ...preview, plots: preview.plots.filter((p) => !off.includes(p.id)) }} labels />}
          <h3>{d.name.ar || d.name.en || '—'}</h3>
          <p className="muted">{d.city.ar || d.city.en} · {t(`e_${d.emirate}` as TKey)}</p>
          <p><b>{money(price)}</b>{t('perMonth')} · {num(plotArea)} {t('m2')}</p>
        </aside>
      </div>
    </div>
  );
}
