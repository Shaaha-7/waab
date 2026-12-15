import { seed } from '../../src/shared/seed';
import { hashPassword } from './auth';
import type { Repo } from './db';
import type { Logger } from './logger';

/** Loads demo data into an empty database. Never runs in production (config refuses it). */
export async function seedDemo(repo: Repo, password: string, log: Logger, cost = 10) {
  if ((await repo.count('users')) > 0) return false;
  const d = seed();
  const hash = await hashPassword(password, cost);
  await repo.tx(async () => {
    for (const u of d.users) await repo.createUser(u, hash);
    for (const s of d.spaces) await repo.put('spaces', s);
    for (const b of d.bookings) await repo.put('bookings', b);
    for (const p of d.payments) await repo.put('payments', p);
    for (const c of d.complaints) await repo.put('complaints', c);
    for (const n of d.notices) await repo.put('notices', n);
    for (const a of d.advisors) await repo.put('advisors', a);
    for (const [i, a] of d.articles.entries()) await repo.put('articles', { ...a, created: new Date(Date.now() - i * 1000).toISOString() } as never);
    for (const q of d.questions) await repo.put('questions', q);
    for (const r of d.reviews) await repo.put('reviews', r);
    await repo.setMeta('booking', String(d.seq)); // the next booking gets number d.seq
  });
  log.info({ users: d.users.length, spaces: d.spaces.length }, 'demo data seeded');
  return true;
}
