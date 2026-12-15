import { createRequire } from 'node:module';
import type { DatabaseSync as DatabaseSyncT } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
// Loaded via require so bundlers (Vite/Vitest) don't try to resolve the newer built-in.
export const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
type DatabaseSync = DatabaseSyncT;
import type { Advisor, Article, Booking, Complaint, Notice, Payment, Question, Review, Space, User } from '../../src/types';

/*
 * Storage: SQLite (node:sqlite, no native build). Each entity is a JSON
 * document plus the columns we filter on, which are indexed. Moving to
 * PostgreSQL means re-implementing this file only.
 */

const MIGRATIONS: string[] = [
  `CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL, password_hash TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_users_role ON users(role);
   CREATE TABLE spaces (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_spaces_owner ON spaces(owner_id, status);
   CREATE INDEX idx_spaces_status ON spaces(status);
   CREATE TABLE bookings (id TEXT PRIMARY KEY, space_id TEXT NOT NULL, grower_id TEXT NOT NULL, owner_id TEXT NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_bookings_grower ON bookings(grower_id);
   CREATE INDEX idx_bookings_owner ON bookings(owner_id, status);
   CREATE INDEX idx_bookings_space ON bookings(space_id);
   CREATE TABLE payments (id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_payments_booking ON payments(booking_id);
   CREATE TABLE complaints (id TEXT PRIMARY KEY, from_id TEXT NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_complaints_status ON complaints(status);
   CREATE TABLE notices (id TEXT PRIMARY KEY, target TEXT NOT NULL, created TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_notices_target ON notices(target, created);
   CREATE TABLE advisors (id TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE TABLE articles (id TEXT PRIMARY KEY, created TEXT NOT NULL, data TEXT NOT NULL);
   CREATE TABLE questions (id TEXT PRIMARY KEY, grower_id TEXT NOT NULL, created TEXT NOT NULL, data TEXT NOT NULL);
   CREATE INDEX idx_questions_grower ON questions(grower_id);
   CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  // v2: ratings & reviews. One review per booking per direction (enforced by the unique index).
  `CREATE TABLE reviews (id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, about TEXT NOT NULL, to_id TEXT NOT NULL, from_id TEXT NOT NULL, created TEXT NOT NULL, data TEXT NOT NULL);
   CREATE UNIQUE INDEX idx_reviews_once ON reviews(booking_id, about);
   CREATE INDEX idx_reviews_to ON reviews(about, to_id);`,
];

interface Tables {
  users: User; spaces: Space; bookings: Booking; payments: Payment; complaints: Complaint;
  notices: Notice; advisors: Advisor; articles: Article; questions: Question; reviews: Review;
}
export type Table = keyof Tables;

// indexed columns derived from each document
const COLUMNS: { [T in Table]: (o: Tables[T]) => Record<string, string> } = {
  users: (u) => ({ email: u.email, role: u.role }),
  spaces: (s) => ({ owner_id: s.ownerId, status: s.status }),
  bookings: (b) => ({ space_id: b.spaceId, grower_id: b.growerId, owner_id: b.ownerId, status: b.status }),
  payments: (p) => ({ booking_id: p.bookingId }),
  complaints: (c) => ({ from_id: c.fromId, status: c.status }),
  notices: (n) => ({ target: n.to, created: n.date }),
  advisors: () => ({}),
  articles: (a) => ({ created: (a as Article & { created?: string }).created ?? new Date().toISOString() }),
  questions: (q) => ({ grower_id: q.growerId, created: q.date }),
  reviews: (r) => ({ booking_id: r.bookingId, about: r.about, to_id: r.toId, from_id: r.fromId, created: r.date }),
};

const ORDER: Partial<Record<Table, string>> = { reviews: 'created DESC', notices: 'created DESC', questions: 'created DESC', articles: 'created DESC', bookings: 'rowid DESC', payments: 'rowid DESC', complaints: 'rowid DESC' };

export function openDb(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec('CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)');
  const row = db.prepare('SELECT v FROM schema_version').get() as { v: number } | undefined;
  let v = row?.v ?? 0;
  if (!row) db.prepare('INSERT INTO schema_version (v) VALUES (0)').run();
  for (; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    db.exec(MIGRATIONS[v]);
    db.prepare('UPDATE schema_version SET v = ?').run(v + 1);
    db.exec('COMMIT');
  }
  return db;
}

export function createRepo(db: DatabaseSync) {
  const parse = <T>(r: unknown) => JSON.parse((r as { data: string }).data) as T;

  function get<T extends Table>(t: T, id: string): Tables[T] | undefined {
    const r = db.prepare(`SELECT data FROM ${t} WHERE id = ?`).get(id);
    return r ? parse<Tables[T]>(r) : undefined;
  }
  /** `where` uses only fixed column names from this file; values are bound parameters. */
  function list<T extends Table>(t: T, where?: string, ...params: (string | number)[]): Tables[T][] {
    const sql = `SELECT data FROM ${t}${where ? ` WHERE ${where}` : ''}${ORDER[t] ? ` ORDER BY ${ORDER[t]}` : ''}`;
    return db.prepare(sql).all(...params).map((r) => parse<Tables[T]>(r));
  }
  function put<T extends Table>(t: T, o: Tables[T]) {
    const cols = COLUMNS[t](o);
    const names = Object.keys(cols);
    const data = JSON.stringify(o);
    if (t === 'users') {
      // users are inserted only through createUser (needs a password hash)
      db.prepare(`UPDATE users SET ${names.map((n) => `${n} = ?`).join(', ')}, data = ? WHERE id = ?`).run(...names.map((n) => cols[n]), data, o.id);
      return;
    }
    const all = ['id', ...names, 'data'];
    db.prepare(`INSERT INTO ${t} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})
      ON CONFLICT(id) DO UPDATE SET ${[...names, 'data'].map((n) => `${n} = excluded.${n}`).join(', ')}`)
      .run(o.id, ...names.map((n) => cols[n]), data);
  }
  function del(t: Table, id: string) { db.prepare(`DELETE FROM ${t} WHERE id = ?`).run(id); }

  function createUser(u: User, passwordHash: string) {
    db.prepare('INSERT INTO users (id, email, role, password_hash, data) VALUES (?, ?, ?, ?, ?)').run(u.id, u.email, u.role, passwordHash, JSON.stringify(u));
  }
  function userByEmail(email: string) {
    const r = db.prepare('SELECT data, password_hash FROM users WHERE email = ?').get(email) as { data: string; password_hash: string } | undefined;
    return r ? { user: JSON.parse(r.data) as User, hash: r.password_hash } : undefined;
  }
  function count(t: Table) { return (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n; }

  /** Run fn atomically. BEGIN IMMEDIATE takes the write lock up front. */
  function tx<R>(fn: () => R): R {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  function nextSeq(key: string, start: number) {
    const r = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined;
    const n = r ? Number(r.value) : start;
    db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(n + 1));
    return n;
  }
  function ping() { return db.prepare('SELECT 1 ok').get() !== undefined; }

  return { get, list, put, del, createUser, userByEmail, count, tx, nextSeq, ping, raw: db };
}

export type Repo = ReturnType<typeof createRepo>;
