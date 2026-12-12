import { useState } from 'react';
import { MessageCircle, Clock } from 'lucide-react';
import { useI18n, type TKey } from '../../i18n';
import { useStore } from '../../store';
import { Avatar, Field, Modal, Segmented, useToast } from '../../components/ui';
import type { Advisor, Article } from '../../types';

export default function Guidance() {
  const { t, L, date } = useI18n();
  const { db, me, actions } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<'learn' | 'experts' | 'mine'>('learn');
  const [ask, setAsk] = useState<Advisor | null>(null);
  const [read, setRead] = useState<Article | null>(null);
  const [text, setText] = useState('');
  const [tag, setTag] = useState<Article['tag'] | 'all'>('all');
  const mine = db.questions.filter((q) => q.growerId === me!.id);
  const arts = db.articles.filter((a) => tag === 'all' || a.tag === tag);

  return (
    <div>
      <h1 className="page-title">{t('guidance')}</h1>
      <Segmented value={tab} onChange={setTab} options={[{ v: 'learn', label: t('articles') }, { v: 'experts', label: t('advisors') }, { v: 'mine', label: `${t('myQuestions')} (${mine.length})` }]} />

      {tab === 'learn' && (
        <>
          <div className="chips mt">
            <button className={`chip ${tag === 'all' ? 'on' : ''}`} onClick={() => setTag('all')}>{t('all')}</button>
            {(['season', 'water', 'soil', 'pests', 'harvest'] as const).map((g) => <button key={g} className={`chip ${tag === g ? 'on' : ''}`} onClick={() => setTag(g)}>{t(`tag_${g}` as TKey)}</button>)}
          </div>
          <div className="article-grid">
            {arts.map((a, i) => (
              <button key={a.id} className={`article-card tg-${a.tag} ${i === 0 ? 'feature' : ''}`} onClick={() => setRead(a)}>
                <span className="badge">{t(`tag_${a.tag}` as TKey)}</span>
                <h3>{L(a.title)}</h3>
                <p>{L(a.body).slice(0, 110)}…</p>
                <small><Clock size={13} /> {a.minutes} {t('readMin')}</small>
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'experts' && (
        <div className="advisor-grid">
          {db.advisors.map((a) => (
            <article key={a.id} className="advisor">
              <Avatar name={L(a.name).replace(/^(د\.|م\.|Dr\.|Eng\.)\s*/, '')} hue={a.hue} size={56} />
              <h3>{L(a.name)}</h3>
              <p className="muted">{L(a.specialty)}</p>
              <div className="row gap center-x"><span className={`badge ${a.available ? 'leaf' : 'mute'}`}>{a.available ? t('online') : t('offline')}</span><span className="muted small">{a.years} {t('years')}</span></div>
              <button className="btn full" disabled={!a.available} onClick={() => setAsk(a)}><MessageCircle size={16} />{t('askAdvisor')}</button>
            </article>
          ))}
        </div>
      )}

      {tab === 'mine' && (
        <ul className="qa">
          {mine.length === 0 && <p className="muted">{t('nothing')}</p>}
          {mine.map((q) => {
            const a = db.advisors.find((x) => x.id === q.advisorId);
            return (
              <li key={q.id}>
                <div className="q"><b>{me!.name}</b><p>{q.text}</p><time>{date(q.date)}</time></div>
                {q.answer ? <div className="a"><b>{a && L(a.name)}</b><p>{q.answer}</p></div> : <span className="badge gold">{t('waiting')}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!ask} onClose={() => setAsk(null)} title={ask ? `${t('askAdvisor')} · ${L(ask.name)}` : ''}>
        <Field label={t('yourQuestion')}><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <button className="btn gold full" disabled={!text.trim()} onClick={() => { actions.ask(ask!.id, text); setText(''); setAsk(null); setTab('mine'); toast(t('sent')); }}>{t('send')}</button>
      </Modal>
      <Modal open={!!read} onClose={() => setRead(null)} title={read ? L(read.title) : ''}>
        {read && <p className="prose">{L(read.body)}</p>}
      </Modal>
    </div>
  );
}
