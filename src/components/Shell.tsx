import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, BookOpen, ClipboardCheck, Compass, FileSignature, Flag, LayoutGrid, LogOut, Megaphone, ReceiptText, Sprout, Users, Wallet, Inbox, Map as MapIcon, BarChart3, Languages } from 'lucide-react';
import { useI18n, type TKey } from '../i18n';
import { useMyNotices, useStore } from '../store';
import { Avatar, Logo, Modal } from './ui';
import type { Role } from '../types';

const NAV: Record<Role, { to: string; k: TKey; icon: ReactNode }[]> = {
  grower: [
    { to: '/grow/explore', k: 'explore', icon: <Compass size={19} /> },
    { to: '/grow/plots', k: 'myPlots', icon: <Sprout size={19} /> },
    { to: '/grow/contracts', k: 'contracts', icon: <FileSignature size={19} /> },
    { to: '/grow/guidance', k: 'guidance', icon: <BookOpen size={19} /> },
  ],
  owner: [
    { to: '/own', k: 'dashboard', icon: <LayoutGrid size={19} /> },
    { to: '/own/spaces', k: 'mySpaces', icon: <MapIcon size={19} /> },
    { to: '/own/requests', k: 'requests', icon: <Inbox size={19} /> },
    { to: '/own/income', k: 'income', icon: <Wallet size={19} /> },
  ],
  admin: [
    { to: '/admin', k: 'overview', icon: <BarChart3 size={19} /> },
    { to: '/admin/listings', k: 'listings', icon: <ClipboardCheck size={19} /> },
    { to: '/admin/users', k: 'users', icon: <Users size={19} /> },
    { to: '/admin/bookings', k: 'bookings', icon: <FileSignature size={19} /> },
    { to: '/admin/payments', k: 'payments', icon: <ReceiptText size={19} /> },
    { to: '/admin/complaints', k: 'complaints', icon: <Flag size={19} /> },
    { to: '/admin/notify', k: 'notifications', icon: <Megaphone size={19} /> },
    { to: '/admin/content', k: 'content', icon: <BookOpen size={19} /> },
  ],
};

export function LangSwitch({ className }: { className?: string }) {
  const { t, toggle } = useI18n();
  return <button translate="no" className={`lang-btn ${className ?? ''}`} onClick={toggle}><Languages size={16} /> {t('switchLang')}</button>;
}

export function Shell() {
  const { me, actions, db } = useStore();
  const { t, date } = useI18n();
  const nav = useNavigate();
  const notices = useMyNotices();
  const [bell, setBell] = useState(false);
  if (!me) return null;
  const unread = notices.filter((n) => !n.readBy.includes(me.id)).length;
  const pending = me.role === 'owner' ? db.bookings.filter((b) => b.ownerId === me.id && b.status === 'requested').length
    : me.role === 'admin' ? db.spaces.filter((s) => s.status === 'pending').length : 0;
  const h = new Date().getHours();

  return (
    <div className={`shell role-${me.role}`}>
      <aside className="rail">
        <NavLink to="/" className="rail-logo"><Logo size={36} /><span translate="no">{t('brand')}</span></NavLink>
        <nav>
          {NAV[me.role].map((n, i) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/own' || n.to === '/admin'} className="rail-link">
              {n.icon}<span>{t(n.k)}</span>
              {i === (me.role === 'owner' ? 2 : 1) && pending > 0 && me.role !== 'grower' && <em className="dot-count">{pending}</em>}
            </NavLink>
          ))}
        </nav>
        <div className="rail-foot">
          <div className="furrows" aria-hidden />
          <button className="rail-link" onClick={async () => { await actions.logout(); nav('/'); }}><LogOut size={19} /><span>{t('signOut')}</span></button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <NavLink to="/" className="topbar-logo" aria-label={t('brand')}><Logo size={30} /></NavLink>
          <div className="greet">
            <span className="greet-sub">{h < 12 ? t('goodMorning') : t('goodEvening')}</span>
            <strong>{me.name}</strong>
          </div>
          <div className="top-actions">
            <LangSwitch />
            <button className="icon-btn bell" onClick={() => setBell(true)} aria-label={unread > 0 ? `${t('notifications')} ${unread}` : t('notifications')}>
              <Bell size={19} />{unread > 0 && <em>{unread}</em>}
            </button>
            <Avatar name={me.name} hue={me.role === 'owner' ? 40 : me.role === 'admin' ? 200 : 90} />
          </div>
        </header>
        <div className="page"><Outlet /></div>
      </div>

      {/* mobile bottom bar */}
      <nav className="tabbar">
        {NAV[me.role].slice(0, 5).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/own' || n.to === '/admin'}>{n.icon}<span>{t(n.k)}</span></NavLink>
        ))}
      </nav>

      <Modal open={bell} onClose={() => setBell(false)} title={t('inbox')}>
        {notices.length === 0 ? <p className="muted">{t('noNotices')}</p> : (
          <>
            <button className="link-btn" onClick={() => actions.markRead()}>{t('markRead')}</button>
            <ul className="notice-list">
              {notices.map((n) => (
                <li key={n.id} className={n.readBy.includes(me.id) ? '' : 'unread'}>
                  <strong>{n.title}</strong><p>{n.body}</p><time>{date(n.date)}</time>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
    </div>
  );
}
