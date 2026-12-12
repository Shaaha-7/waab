import { useState } from 'react';
import { Search, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useStore } from '../../store';
import { Avatar, Segmented } from '../../components/ui';
import type { Role } from '../../types';

export default function AdminUsers() {
  const { t, date } = useI18n();
  const { db, actions } = useStore();
  const [role, setRole] = useState<Role | 'all'>('all');
  const [q, setQ] = useState('');
  const list = db.users.filter((u) => (role === 'all' || u.role === role) && (u.name + u.email + u.phone).toLowerCase().includes(q.toLowerCase()));
  const roleName = (r: Role) => t(r === 'grower' ? 'roleGrower' : r === 'owner' ? 'roleOwner' : 'roleAdmin');
  return (
    <div>
      <h1 className="page-title">{t('users')}</h1>
      <div className="row gap wrap">
        <Segmented value={role} onChange={setRole} options={[{ v: 'all', label: t('all') }, { v: 'grower', label: t('roleGrower') }, { v: 'owner', label: t('roleOwner') }, { v: 'admin', label: t('roleAdmin') }]} />
        <div className="search slim"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPh')} /></div>
      </div>
      <div className="table-wrap mt">
        <table className="tbl">
          <thead><tr><th>{t('name')}</th><th>{t('role')}</th><th>{t('phone')}</th><th>{t('joined')}</th><th>{t('status')}</th><th /></tr></thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id} className={u.suspended ? 'dim' : ''}>
                <td><div className="row gap"><Avatar name={u.name} size={32} hue={u.role === 'owner' ? 40 : u.role === 'admin' ? 200 : 90} /><div><b>{u.name}</b> {u.verified && <ShieldCheck size={13} className="leaf-t" />}<br /><small className="muted" dir="ltr">{u.email}</small></div></div></td>
                <td>{roleName(u.role)}</td>
                <td dir="ltr" className="mono">{u.phone}</td>
                <td>{date(u.joined)}</td>
                <td>{u.suspended ? <span className="badge clay">{t('suspend')}</span> : u.verified ? <span className="badge leaf">{t('verify')}</span> : <span className="badge gold">{t('l_pending')}</span>}</td>
                <td className="row gap">
                  {!u.verified && <button className="btn small" onClick={() => actions.setUser(u.id, { verified: true })}>{t('verify')}</button>}
                  {u.role !== 'admin' && <button className="btn small ghost" onClick={() => actions.setUser(u.id, { suspended: !u.suspended })}>{u.suspended ? t('restore') : t('suspend')}</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
