import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, Plus, Sprout } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { FieldArt } from '../../components/Field';
import { Empty, Field, GrowthRing, Modal, StatusBadge, useToast } from '../../components/ui';
import type { Booking, CropLog } from '../../types';

const STAGES: CropLog['stage'][] = ['prep', 'sowing', 'sprouting', 'growing', 'flowering', 'harvest'];

function PlotTracker({ b }: { b: Booking }) {
  const { t, L, num, date } = useI18n();
  const { db, actions } = useStore();
  const toast = useToast();
  const s = db.spaces.find((x) => x.id === b.spaceId)!;
  const [crop, setCrop] = useState(b.crop ?? '');
  const [logOpen, setLogOpen] = useState(false);
  const [issue, setIssue] = useState(false);
  const [stage, setStage] = useState<CropLog['stage']>(b.logs.at(-1)?.stage ?? 'prep');
  const [note, setNote] = useState('');
  const [subj, setSubj] = useState(''); const [body, setBody] = useState('');

  const start = new Date(b.start).getTime();
  const end = new Date(b.start); end.setMonth(end.getMonth() + b.months);
  const totalDays = Math.round((end.getTime() - start) / 864e5);
  const day = Math.max(0, Math.min(totalDays, Math.round((Date.now() - start) / 864e5)));
  const cur = STAGES.indexOf(b.logs.at(-1)?.stage ?? 'prep');
  // focus only on this booking's plots
  const focus = { ...s, plots: s.plots.filter((p) => b.plotIds.includes(p.id)).map((p) => ({ ...p, status: 'available' as const })) };

  return (
    <article className="tracker">
      <div className="tr-left">
        <GrowthRing pct={day / totalDays} size={200}>
          <small>{t('dayOf')}</small>
          <b>{num(day)}</b>
          <small>{t('of')} {num(totalDays)}</small>
        </GrowthRing>
        <p className="tr-left-n"><b>{num(totalDays - day)}</b> {t('daysLeft')}</p>
      </div>
      <div className="tr-main">
        <div className="row between wrap">
          <div>
            <h2>{L(s.name)} <span className="mono muted" dir="ltr">· {s.plots.filter((p) => b.plotIds.includes(p.id)).map((p) => p.label).join(', ')}</span></h2>
            <p className="muted">{L(s.city)} · {t('ends')} {date(end.toISOString())}</p>
          </div>
          <div className="row gap"><span className="muted small">{t('contractStatus')}</span><StatusBadge s={b.status} /></div>
        </div>

        <div className="crop-input">
          <Sprout size={18} />
          <input placeholder={t('setCrop')} value={crop} onChange={(e) => setCrop(e.target.value)} onBlur={() => crop !== b.crop && actions.setCrop(b.id, crop)} />
        </div>

        <ol className="stages">
          {STAGES.map((st, i) => <li key={st} className={i < cur ? 'done' : i === cur ? 'now' : ''}><span className="st-dot" /><small>{t(`st_${st}` as TKey)}</small></li>)}
        </ol>

        <div className="tr-cols">
          <div className="mini-field"><FieldArt space={focus} labels /></div>
          <div className="journal">
            <div className="row between"><h3>{t('journal')}</h3><button className="btn small" onClick={() => setLogOpen(true)}><Plus size={15} />{t('addLog')}</button></div>
            {b.logs.length === 0 ? <p className="muted">{t('noLogs')}</p> : (
              <ul tabIndex={0} aria-label={t('journal')}>
                {[...b.logs].reverse().map((l) => (
                  <li key={l.id}><span className={`badge leaf`}>{t(`st_${l.stage}` as TKey)}</span><p>{l.note}</p><time>{date(l.date)}</time></li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <button className="link-btn danger" onClick={() => setIssue(true)}><Flag size={14} />{t('reportIssue')}</button>
      </div>

      <Modal open={logOpen} onClose={() => setLogOpen(false)} title={t('addLog')}>
        <Field label={t('stage')}>
          <div className="chips">{STAGES.map((st) => <button type="button" key={st} className={`chip ${stage === st ? 'on' : ''}`} onClick={() => setStage(st)}>{t(`st_${st}` as TKey)}</button>)}</div>
        </Field>
        <Field label={t('note')}><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="btn gold full" disabled={!note.trim()} onClick={() => { actions.addLog(b.id, { stage, note }); setNote(''); setLogOpen(false); }}>{t('save')}</button>
      </Modal>

      <Modal open={issue} onClose={() => setIssue(false)} title={t('newComplaint')}>
        <Field label={t('subject')}><input value={subj} onChange={(e) => setSubj(e.target.value)} /></Field>
        <Field label={t('details')}><textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <button className="btn gold full" disabled={!subj.trim()} onClick={() => { actions.complain(subj, body, b.id); setIssue(false); setSubj(''); setBody(''); toast(t('complaintSent')); }}>{t('submit')}</button>
      </Modal>
    </article>
  );
}

export default function MyPlots() {
  const { t } = useI18n();
  const { db, me } = useStore();
  const active = db.bookings.filter((b) => b.growerId === me!.id && b.status === 'active');
  return (
    <div>
      <h1 className="page-title">{t('myPlots')}</h1>
      {active.length === 0 ? <Empty><Link className="link-btn" to="/grow/explore">{t('noBookings')}</Link></Empty> : <div className="stack">{active.map((b) => <PlotTracker key={b.id} b={b} />)}</div>}
    </div>
  );
}
