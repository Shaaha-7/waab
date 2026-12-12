import { useState } from 'react';
import { Send } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { Field, useToast } from '../../components/ui';
import type { Notice } from '../../types';

export default function AdminNotify() {
  const { t, date } = useI18n();
  const { db, actions } = useStore();
  const toast = useToast();
  const [to, setTo] = useState<Notice['to']>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const aud = (x: string) => x === 'all' ? t('everyone') : x === 'grower' ? t('roleGrower') : x === 'owner' ? t('roleOwner') : x === 'admin' ? t('roleAdmin') : db.users.find((u) => u.id === x)?.name ?? x;
  return (
    <div>
      <h1 className="page-title">{t('notifications')}</h1>
      <div className="two-col">
        <section className="panel">
          <h2>{t('sendNotice')}</h2>
          <Field label={t('audience')}>
            <select value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="all">{t('everyone')}</option><option value="grower">{t('roleGrower')}</option><option value="owner">{t('roleOwner')}</option>
              <optgroup label={t('users')}>{db.users.filter((u) => u.role !== 'admin').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</optgroup>
            </select>
          </Field>
          <Field label={t('title')}><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label={t('message')}><textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
          <div className="phone-preview">
            <div className="pp-notif"><b>{title || t('title')}</b><p>{body || t('message')}</p></div>
          </div>
          <button className="btn gold full" disabled={!title.trim()} onClick={() => { actions.sendNotice(to, title, body); setTitle(''); setBody(''); toast(t('sent')); }}><Send size={16} />{t('sendNotice')}</button>
        </section>
        <section className="panel">
          <h2>{t('sent')}</h2>
          <ul className="notice-list">
            {db.notices.map((n) => <li key={n.id}><span className="badge">{aud(n.to)}</span><strong>{n.title}</strong><p>{n.body}</p><time>{date(n.date)}</time></li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}
