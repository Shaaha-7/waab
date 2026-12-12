import { randomUUID } from 'node:crypto';
import type { Booking, DB, Notice, Plot, User } from '../../src/types';
import type { Config } from './config';
import type { Repo } from './db';
import type { Jobs } from './jobs';
import type { Logger } from './logger';

export interface Ctx {
  cfg: Config;
  repo: Repo;
  log: Logger;
  jobs: Jobs;
  flags: Set<string>;
  cache: { publicData: Pick<DB, 'spaces' | 'advisors' | 'articles' | 'users'> | null };
}

export const newId = (prefix = '') => prefix + randomUUID().replace(/-/g, '').slice(0, 12);
export const now = () => new Date().toISOString();

/** What other users may see about someone: never email, phone or anything private. */
export const publicProfile = (u: User): User => ({ id: u.id, name: u.name, role: u.role, verified: u.verified, email: '', phone: '', suspended: false, joined: u.joined });

export function setPlots(ctx: Ctx, b: Booking, status: Plot['status']) {
  const s = ctx.repo.get('spaces', b.spaceId);
  if (!s) return;
  s.plots.forEach((p) => { if (b.plotIds.includes(p.id)) p.status = status; });
  ctx.repo.put('spaces', s);
  ctx.cache.publicData = null;
}

/** Stores an in-app notification; for a single user also queues an email job. */
export function notify(ctx: Ctx, to: Notice['to'], title: string, body: string) {
  ctx.repo.put('notices', { id: newId('n'), to, title, body, date: now(), readBy: [] });
  if (to !== 'all' && to !== 'grower' && to !== 'owner' && to !== 'admin') ctx.jobs.enqueue('email', { userId: to, title });
}

/** Everything the signed-in user (or a visitor) is allowed to see, in the shape the app uses. */
export function bootstrap(ctx: Ctx, me?: User): DB {
  const { repo } = ctx;
  if (!ctx.cache.publicData) {
    const spaces = repo.list('spaces', 'status = ?', 'published');
    const ownerIds = new Set(spaces.map((s) => s.ownerId));
    ctx.cache.publicData = {
      spaces,
      advisors: repo.list('advisors'),
      articles: repo.list('articles'),
      users: repo.list('users', "role = 'owner'").filter((u) => ownerIds.has(u.id)).map(publicProfile),
    };
  }
  const pub = ctx.cache.publicData;
  const empty: DB = { users: pub.users, spaces: pub.spaces, advisors: pub.advisors, articles: pub.articles, bookings: [], payments: [], complaints: [], notices: [], questions: [], seq: 0 };
  if (!me) return empty;

  const scrubReads = (n: Notice): Notice => ({ ...n, readBy: n.readBy.includes(me.id) ? [me.id] : [] });
  const notices = repo.list('notices', 'target IN (?, ?, ?)', 'all', me.role, me.id).map(scrubReads);

  if (me.role === 'admin') {
    return {
      users: repo.list('users'), spaces: repo.list('spaces'), bookings: repo.list('bookings'), payments: repo.list('payments'),
      complaints: repo.list('complaints'), notices: repo.list('notices'), advisors: pub.advisors, articles: pub.articles,
      questions: repo.list('questions'), seq: 0,
    };
  }

  const bookings = me.role === 'grower' ? repo.list('bookings', 'grower_id = ?', me.id) : repo.list('bookings', 'owner_id = ?', me.id);
  const bookingIds = new Set(bookings.map((b) => b.id));
  const spaces = new Map(pub.spaces.map((s) => [s.id, s]));
  if (me.role === 'owner') repo.list('spaces', 'owner_id = ?', me.id).forEach((s) => spaces.set(s.id, s));
  bookings.forEach((b) => { if (!spaces.has(b.spaceId)) { const s = repo.get('spaces', b.spaceId); if (s) spaces.set(s.id, s); } });

  const users = new Map(pub.users.map((u) => [u.id, u]));
  for (const b of bookings) {
    const other = repo.get('users', me.role === 'grower' ? b.ownerId : b.growerId);
    if (other) users.set(other.id, publicProfile(other));
  }
  users.set(me.id, me);

  return {
    ...empty,
    users: [...users.values()],
    spaces: [...spaces.values()],
    bookings,
    payments: repo.list('payments').filter((p) => bookingIds.has(p.bookingId)),
    complaints: repo.list('complaints', 'from_id = ?', me.id),
    notices,
    questions: me.role === 'grower' ? repo.list('questions', 'grower_id = ?', me.id) : [],
  };
}
