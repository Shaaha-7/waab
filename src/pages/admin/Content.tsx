import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { Avatar, Field, Modal, Segmented, useToast } from '../../components/ui';
import type { Article } from '../../types';

export default function AdminContent() {
  const { t, L, date } = useI18n();
  const { db, actions } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<'advisors' | 'articles' | 'qa'>('advisors');
  const [addA, setAddA] = useState(false);
  const [addArt, setAddArt] = useState(false);
  const [a, setA] = useState({ nameAr: '', nameEn: '', spAr: '', spEn: '', years: 5 });
  const [ar, setAr] = useState({ tAr: '', tEn: '', bAr: '', bEn: '', tag: 'season' as Article['tag'], minutes: 3 });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const open = db.questions.filter((q) => !q.answer);

  return (
    <div>
      <h1 className="page-title">{t('content')}</h1>
      <Segmented value={tab} onChange={setTab} options={[{ v: 'advisors', label: t('advisors') }, { v: 'articles', label: t('articles') }, { v: 'qa', label: `${t('questions')} (${open.length})` }]} />

      {tab === 'advisors' && (
        <>
          <button className="btn gold mt" onClick={() => setAddA(true)}><Plus size={16} />{t('addAdvisor')}</button>
          <div className="advisor-grid">
            {db.advisors.map((x) => (
              <article key={x.id} className="advisor">
                <Avatar name={L(x.name).replace(/^(د\.|م\.|Dr\.|Eng\.)\s*/, '')} hue={x.hue} size={52} />
                <h3>{L(x.name)}</h3><p className="muted">{L(x.specialty)} · {x.years} {t('years')}</p>
                <button className={`btn small ${x.available ? '' : 'ghost'}`} onClick={() => actions.toggleAdvisor(x.id)}>{x.available ? t('online') : t('offline')}</button>
              </article>
            ))}
          </div>
        </>
      )}

      {tab === 'articles' && (
        <>
          <button className="btn gold mt" onClick={() => setAddArt(true)}><Plus size={16} />{t('addArticle')}</button>
          <ul className="art-list">
            {db.articles.map((x) => (
              <li key={x.id}><span className="badge">{t(`tag_${x.tag}` as TKey)}</span><b>{L(x.title)}</b><span className="muted small">{x.minutes} {t('readMin')}</span>
                <button className="icon-btn" onClick={() => actions.removeArticle(x.id)} aria-label="delete"><Trash2 size={15} /></button></li>
            ))}
          </ul>
        </>
      )}

      {tab === 'qa' && (
        <ul className="qa mt">
          {db.questions.map((q) => {
            const g = db.users.find((u) => u.id === q.growerId); const adv = db.advisors.find((x) => x.id === q.advisorId);
            return (
              <li key={q.id}>
                <div className="q"><b>{g?.name} → {adv && L(adv.name)}</b><p>{q.text}</p><time>{date(q.date)}</time></div>
                {q.answer ? <div className="a"><p>{q.answer}</p></div> : (
                  <div className="row gap">
                    <input className="grow" placeholder={t('answer')} value={answers[q.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
                    <button className="btn small gold" disabled={!answers[q.id]?.trim()} onClick={() => actions.answer(q.id, answers[q.id])}>{t('send')}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={addA} onClose={() => setAddA(false)} title={t('addAdvisor')}>
        <div className="form-grid">
          <Field label={t('nameAr')}><input dir="rtl" value={a.nameAr} onChange={(e) => setA({ ...a, nameAr: e.target.value })} /></Field>
          <Field label={t('nameEn')}><input dir="ltr" value={a.nameEn} onChange={(e) => setA({ ...a, nameEn: e.target.value })} /></Field>
          <Field label={`${t('specialty')} (AR)`}><input dir="rtl" value={a.spAr} onChange={(e) => setA({ ...a, spAr: e.target.value })} /></Field>
          <Field label={`${t('specialty')} (EN)`}><input dir="ltr" value={a.spEn} onChange={(e) => setA({ ...a, spEn: e.target.value })} /></Field>
          <Field label={t('yearsExp')}><input type="number" min={0} value={a.years} onChange={(e) => setA({ ...a, years: +e.target.value })} /></Field>
        </div>
        <button className="btn gold full" disabled={!a.nameAr || !a.nameEn} onClick={() => { actions.addAdvisor({ name: { ar: a.nameAr, en: a.nameEn }, specialty: { ar: a.spAr, en: a.spEn }, years: a.years, available: true, hue: Math.floor(Math.random() * 360) }); setAddA(false); toast(t('sent')); }}>{t('save')}</button>
      </Modal>

      <Modal open={addArt} onClose={() => setAddArt(false)} title={t('addArticle')} wide>
        <div className="form-grid">
          <Field label={`${t('title')} (AR)`}><input dir="rtl" value={ar.tAr} onChange={(e) => setAr({ ...ar, tAr: e.target.value })} /></Field>
          <Field label={`${t('title')} (EN)`}><input dir="ltr" value={ar.tEn} onChange={(e) => setAr({ ...ar, tEn: e.target.value })} /></Field>
          <Field label={`${t('body')} (AR)`}><textarea dir="rtl" rows={5} value={ar.bAr} onChange={(e) => setAr({ ...ar, bAr: e.target.value })} /></Field>
          <Field label={`${t('body')} (EN)`}><textarea dir="ltr" rows={5} value={ar.bEn} onChange={(e) => setAr({ ...ar, bEn: e.target.value })} /></Field>
          <Field label={t('tag')}><select value={ar.tag} onChange={(e) => setAr({ ...ar, tag: e.target.value as Article['tag'] })}>{(['season', 'water', 'soil', 'pests', 'harvest'] as const).map((g) => <option key={g} value={g}>{t(`tag_${g}` as TKey)}</option>)}</select></Field>
          <Field label={t('minutes')}><input type="number" min={1} value={ar.minutes} onChange={(e) => setAr({ ...ar, minutes: +e.target.value })} /></Field>
        </div>
        <button className="btn gold full" disabled={!ar.tAr || !ar.tEn} onClick={() => { actions.addArticle({ title: { ar: ar.tAr, en: ar.tEn }, body: { ar: ar.bAr, en: ar.bEn }, tag: ar.tag, minutes: ar.minutes }); setAddArt(false); toast(t('sent')); }}>{t('save')}</button>
      </Modal>
    </div>
  );
}
