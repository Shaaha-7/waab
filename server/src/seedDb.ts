import { seed } from '../../src/shared/seed';
import { hashPassword } from './auth';
import type { Repo } from './db';
import type { Logger } from './logger';

/** Loads demo data into an empty database. Never runs in production (config refuses it). */
export async function seedDemo(repo: Repo, password: string, log: Logger, cost = 10) {
  if (repo.count('users') > 0) return false;
  const d = seed();
  const hash = await hashPassword(password, cost);
  repo.tx(() => {
    d.users.forEach((u) => repo.createUser(u, hash));
    d.spaces.forEach((s) => repo.put('spaces', s));
    d.bookings.forEach((b) => repo.put('bookings', b));
    d.payments.forEach((p) => repo.put('payments', p));
    d.complaints.forEach((c) => repo.put('complaints', c));
    d.notices.forEach((n) => repo.put('notices', n));
    d.advisors.forEach((a) => repo.put('advisors', a));
    d.articles.forEach((a, i) => repo.put('articles', { ...a, created: new Date(Date.now() - i * 1000).toISOString() } as never));
    d.questions.forEach((q) => repo.put('questions', q));
    d.reviews.forEach((r) => repo.put('reviews', r));
    repo.nextSeq('booking', d.seq);
    repo.raw.prepare("UPDATE meta SET value = ? WHERE key = 'booking'").run(String(d.seq));
  });
  log.info({ users: d.users.length, spaces: d.spaces.length }, 'demo data seeded');
  return true;
}
