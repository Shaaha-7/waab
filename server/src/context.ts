import { randomUUID } from 'node:crypto';
import type { Booking, DB, Notice, Plot, Review, User } from '../../src/types';
import { summarize } from '../../src/shared/ratings';
import type { Config } from './config';
import type { Repo } from './db';
import type { Jobs } from './jobs';
import type { Logger } from './logger';
import type { PaymentProvider } from './payments';

export interface Ctx {
  cfg: Config;
  repo: Repo;
  log: Logger;
  jobs: Jobs;
  flags: Set<string>;
  payments: PaymentProvider | null;
  cache: { publicData: Pick<DB, 'spaces' | 'advisors' | 'articles' | 'users' | 'reviews'> | null };
}

export const newId = (prefix = '') => prefix + randomUUID().replace(/-/g, '').slice(0, 12);
export const now = () => new Date().toISOString();

/** What other users may see about someone: never email, phone or anything private. */
export const publicProfile = (u: User): User => ({ id: u.id, name: u.name, role: u.role, verified: u.verified, email: '', phone: '', suspended: false, joined: u.joined, rating: u.rating, reviews: u.reviews });

export async function setPlots(ctx: Ctx, b: Booking, status: Plot['status']) {
  const s = await ctx.repo.get('spaces', b.spaceId);
  if (!s) return;
  s.plots.forEach((p) => { if (b.plotIds.includes(p.id)) p.status = status; });
  await ctx.repo.put('spaces', s);
  ctx.cache.publicData = null;
}

/** Recompute the stored average for a space or grower after a review changes. */
export async function refreshRating(ctx: Ctx, about: Review['about'], toId: string) {
  const sum = summarize(await ctx.repo.list('reviews', 'about = ? AND to_id = ?', about, toId), about, toId);
  if (about === 'space') {
    const s = await ctx.repo.get('spaces', toId);
    if (s) await ctx.repo.put('spaces', { ...s, ...sum });
  } else {
    const u = await ctx.repo.get('users', toId);
    if (u) await ctx.repo.put('users', { ...u, ...sum });
  }
  ctx.cache.publicData = null;
}

/** Stores an in-app notification; for a single user also queues an email job. */
export async function notify(ctx: Ctx, to: Notice['to'], title: string, body: string) {
  await ctx.repo.put('notices', { id: newId('n'), to, title, body, date: now(), readBy: [] });
  if (to !== 'all' && to !== 'grower' && to !== 'owner' && to !== 'admin') ctx.jobs.enqueue('email', { userId: to, title });
}

/** Everything the signed-in user (or a visitor) is allowed to see, in the shape the app uses. */
export async function bootstrap(ctx: Ctx, me?: User): Promise<DB> {
  const { repo } = ctx;
  let pub = ctx.cache.publicData;
  if (!pub) {
    const writesBefore = repo.writes();
    const spaces = await repo.list('spaces', 'status = ?', 'published');
    const published = new Set(spaces.map((s) => s.id));
    const reviews = (await repo.list('reviews', "about = 'space'")).filter((r) => !r.hidden && published.has(r.toId));
    // owners of published spaces + growers who wrote the public reviews (names only)
    const people = new Set([...spaces.map((s) => s.ownerId), ...reviews.map((r) => r.fromId)]);
    pub = {
      spaces,
      advisors: await repo.list('advisors'),
      articles: await repo.list('articles'),
      users: (await repo.list('users')).filter((u) => people.has(u.id)).map(publicProfile),
      reviews,
    };
    // Cache it only if nothing was written while it was being read (it could be stale otherwise).
    if (repo.writes() === writesBefore) ctx.cache.publicData = pub;
  }
  const empty: DB = { users: pub.users, spaces: pub.spaces, advisors: pub.advisors, articles: pub.articles, bookings: [], payments: [], complaints: [], notices: [], questions: [], reviews: pub.reviews, seq: 0 };
  if (!me) return empty;

  const scrubReads = (n: Notice): Notice => ({ ...n, readBy: n.readBy.includes(me.id) ? [me.id] : [] });
  const notices = (await repo.list('notices', 'target IN (?, ?, ?)', 'all', me.role, me.id)).map(scrubReads);

  if (me.role === 'admin') {
    return {
      users: await repo.list('users'), spaces: await repo.list('spaces'), bookings: await repo.list('bookings'), payments: await repo.list('payments'),
      complaints: await repo.list('complaints'), notices: await repo.list('notices'), advisors: pub.advisors, articles: pub.articles,
      questions: await repo.list('questions'), reviews: await repo.list('reviews'), seq: 0,
    };
  }

  const bookings = me.role === 'grower' ? await repo.list('bookings', 'grower_id = ?', me.id) : await repo.list('bookings', 'owner_id = ?', me.id);
  const bookingIds = new Set(bookings.map((b) => b.id));
  const spaces = new Map(pub.spaces.map((s) => [s.id, s]));
  if (me.role === 'owner') (await repo.list('spaces', 'owner_id = ?', me.id)).forEach((s) => spaces.set(s.id, s));
  for (const b of bookings) if (!spaces.has(b.spaceId)) { const s = await repo.get('spaces', b.spaceId); if (s) spaces.set(s.id, s); }

  const users = new Map(pub.users.map((u) => [u.id, u]));
  for (const b of bookings) {
    const other = await repo.get('users', me.role === 'grower' ? b.ownerId : b.growerId);
    if (other) users.set(other.id, publicProfile(other));
  }

  // Reviews: public ones, the ones I wrote or received, reviews on my own spaces,
  // and (owners) what other owners said about growers who booked with me.
  const reviews = new Map(pub.reviews.map((r) => [r.id, r]));
  const add = (list: Review[]) => list.forEach((r) => { if (!r.hidden || r.fromId === me.id) reviews.set(r.id, r); });
  add(await repo.list('reviews', 'from_id = ?', me.id));
  if (me.role === 'grower') add(await repo.list('reviews', "about = 'grower' AND to_id = ?", me.id));
  if (me.role === 'owner') {
    for (const sid of spaces.keys()) if (spaces.get(sid)!.ownerId === me.id) add(await repo.list('reviews', "about = 'space' AND to_id = ?", sid));
    for (const gid of new Set(bookings.map((b) => b.growerId))) add(await repo.list('reviews', "about = 'grower' AND to_id = ?", gid));
  }
  for (const r of reviews.values()) {
    if (!users.has(r.fromId)) { const u = await repo.get('users', r.fromId); if (u) users.set(u.id, publicProfile(u)); }
  }
  users.set(me.id, me);

  return {
    ...empty,
    reviews: [...reviews.values()],
    users: [...users.values()],
    spaces: [...spaces.values()],
    bookings,
    payments: (await repo.list('payments')).filter((p) => bookingIds.has(p.bookingId)),
    complaints: await repo.list('complaints', 'from_id = ?', me.id),
    notices,
    questions: me.role === 'grower' ? await repo.list('questions', 'grower_id = ?', me.id) : [],
  };
}
