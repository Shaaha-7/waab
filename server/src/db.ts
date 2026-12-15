import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import pg from 'pg';
import type { Advisor, Article, Booking, Complaint, Notice, Payment, Question, Review, Space, User } from '../../src/types';

/*
 * Storage: PostgreSQL (Neon in production, via `pg`). Each entity is a JSONB
 * document plus the columns we filter on, which are indexed.
 *
 * Without DATABASE_URL (development and tests only; config refuses it in
 * production) the same SQL runs on PGlite, an embedded Postgres, in memory
 * (DB_PATH=':memory:') or in a local folder.
 *
 * Transactions: repo.tx() checks out one connection and every repo call made
 * inside it (also from helpers that only see ctx.repo) is routed to that
 * connection through AsyncLocalStorage. Each transaction first takes one
 * advisory lock, so writers queue up exactly like they did on SQLite: no
 * double bookings, no lost updates.
 */

const WRITE_LOCK = 7_310_001;
const MIGRATE_LOCK = 7_310_002;

const MIGRATIONS: string[] = [
  `CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL, role text NOT NULL, password_hash text NOT NULL, data jsonb NOT NULL);
   CREATE UNIQUE INDEX idx_users_email ON users (lower(email));
   CREATE INDEX idx_users_role ON users (role);
   CREATE TABLE spaces (id text PRIMARY KEY, owner_id text NOT NULL, status text NOT NULL, data jsonb NOT NULL);
   CREATE INDEX idx_spaces_owner ON spaces (owner_id, status);
   CREATE INDEX idx_spaces_status ON spaces (status);
   CREATE TABLE bookings (seq bigint GENERATED ALWAYS AS IDENTITY, id text PRIMARY KEY, space_id text NOT NULL, grower_id text NOT NULL, owner_id text NOT NULL, status text NOT NULL, data jsonb NOT NULL);
   CREATE INDEX idx_bookings_grower ON bookings (grower_id);
   CREATE INDEX idx_bookings_owner ON bookings (owner_id, status);
   CREATE INDEX idx_bookings_space ON bookings (space_id);
   CREATE INDEX idx_bookings_status ON bookings (status);
   CREATE TABLE payments (seq bigint GENERATED ALWAYS AS IDENTITY, id text PRIMARY KEY, booking_id text NOT NULL, data jsonb NOT NULL);
   CREATE INDEX idx_payments_booking ON payments (booking_id);
   CREATE TABLE complaints (seq bigint GENERATED ALWAYS AS IDENTITY, id text PRIMARY KEY, from_id text NOT NULL, status text NOT NULL, data jsonb NOT NULL);
   CREATE INDEX idx_complaints_status ON complaints (status);
   CREATE INDEX idx_complaints_from ON complaints (from_id);
   CREATE TABLE notices (id text PRIMARY KEY, target text NOT NULL, created text NOT NULL, data jsonb NOT NULL);
   CREATE INDEX idx_notices_target ON notices (target, created);
   CREATE TABLE advisors (id text PRIMARY KEY, data jsonb NOT NULL);
   CREATE TABLE articles (id text PRIMARY KEY, created text NOT NULL, data jsonb NOT NULL);
   CREATE TABLE questions (id text PRIMARY KEY, grower_id text NOT NULL, created text NOT NULL, data jsonb NOT NULL);
   CREATE INDEX idx_questions_grower ON questions (grower_id);
   CREATE TABLE meta (key text PRIMARY KEY, value text NOT NULL);`,
  // v2: ratings & reviews. One review per booking per direction (enforced by the unique index).
  `CREATE TABLE reviews (id text PRIMARY KEY, booking_id text NOT NULL, about text NOT NULL, to_id text NOT NULL, from_id text NOT NULL, created text NOT NULL, data jsonb NOT NULL);
   CREATE UNIQUE INDEX idx_reviews_once ON reviews (booking_id, about);
   CREATE INDEX idx_reviews_to ON reviews (about, to_id);
   CREATE INDEX idx_reviews_from ON reviews (from_id);`,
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

// Newest first. `seq` keeps insertion order, as SQLite's rowid did.
const ORDER: Partial<Record<Table, string>> = { reviews: 'created DESC', notices: 'created DESC', questions: 'created DESC', articles: 'created DESC', bookings: 'seq DESC', payments: 'seq DESC', complaints: 'seq DESC' };

/* ---------- drivers: node-postgres (Neon) or PGlite (dev/tests) ---------- */

type Row = Record<string, unknown>;
interface Queryable {
  query<R extends Row = Row>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
  exec(sql: string): Promise<unknown>;
}
interface Driver extends Queryable {
  kind: 'postgres' | 'pglite';
  ready: Promise<void>;
  transaction<R>(fn: (q: Queryable) => Promise<R>): Promise<R>;
  close(): Promise<void>;
}

function postgresDriver(url: string, onError: (err: Error) => void): Driver {
  // Pooled Neon endpoint; SSL comes from ?sslmode=require in the URL.
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000 });
  pool.on('error', onError); // an idle connection dropped by the server must not crash the process
  const wrap = (c: pg.Pool | pg.PoolClient): Queryable => ({
    query: async <R extends Row>(sql: string, params?: unknown[]) => ({ rows: (await c.query(sql, params)).rows as R[] }),
    exec: (sql) => c.query(sql),
  });
  return {
    kind: 'postgres',
    ...wrap(pool),
    ready: Promise.resolve(),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await fn(wrap(client));
        await client.query('COMMIT');
        return r;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally { client.release(); }
    },
    close: () => pool.end(),
  };
}

function pgliteDriver(path: string): Driver {
  // Loaded on demand: PGlite is a dev dependency and is not in the production image.
  const db = (async () => {
    const { PGlite } = await import('@electric-sql/pglite');
    if (path !== ':memory:') mkdirSync(path, { recursive: true });
    const p = path === ':memory:' ? new PGlite() : new PGlite(path);
    await p.waitReady;
    return p;
  })();
  return {
    kind: 'pglite',
    ready: db.then(() => {}),
    query: async <R extends Row>(sql: string, params?: unknown[]) => ({ rows: (await (await db).query<R>(sql, params)).rows }),
    exec: async (sql) => (await db).exec(sql),
    transaction: async (fn) => (await db).transaction((tx) => fn({
      query: async <R extends Row>(sql: string, params?: unknown[]) => ({ rows: (await tx.query<R>(sql, params)).rows }),
      exec: (sql) => tx.exec(sql),
    })),
    close: async () => { await (await db).close(); },
  };
}

export interface DbOptions { url?: string; path?: string; onError?: (err: Error) => void }

/** Open the database and apply pending migrations (under a lock, so two instances never race). */
export function openDb({ url, path = ':memory:', onError = () => {} }: DbOptions) {
  const driver = url ? postgresDriver(url, onError) : pgliteDriver(path);
  const migrated = (async () => {
    await driver.ready;
    await driver.transaction(async (q) => {
      await q.query('SELECT pg_advisory_xact_lock($1)', [MIGRATE_LOCK]);
      await q.exec('CREATE TABLE IF NOT EXISTS schema_version (v integer NOT NULL)');
      const row = (await q.query<{ v: number }>('SELECT v FROM schema_version')).rows[0];
      if (!row) await q.query('INSERT INTO schema_version (v) VALUES (0)');
      for (let v = row?.v ?? 0; v < MIGRATIONS.length; v++) {
        await q.exec(MIGRATIONS[v]);
        await q.query('UPDATE schema_version SET v = $1', [v + 1]);
      }
    });
  })();
  migrated.catch(() => {}); // reported to whoever awaits ready(); avoids an unhandled rejection meanwhile
  return { driver, ready: () => migrated };
}
export type Db = ReturnType<typeof openDb>;

/** `?` placeholders (from fixed strings in this codebase) → Postgres `$1..$n`. */
const numbered = (sql: string) => { let i = 0; return sql.replace(/\?/g, () => `$${++i}`); };

export function createRepo({ driver, ready }: Db) {
  const txConn = new AsyncLocalStorage<Queryable>();
  const conn = async () => { await ready(); return txConn.getStore() ?? driver; };
  let writeCount = 0; // bumped by every put/del/createUser; lets callers detect concurrent writes
  const rows = async <R extends Row>(sql: string, params: unknown[] = []) => (await (await conn()).query<R>(sql, params)).rows;
  type Doc = { data: unknown };

  async function get<T extends Table>(t: T, id: string): Promise<Tables[T] | undefined> {
    const [r] = await rows<Doc>(`SELECT data FROM ${t} WHERE id = $1`, [id]);
    return r ? (r.data as Tables[T]) : undefined;
  }
  /** `where` uses only fixed column names from this codebase, with `?` placeholders; values are bound parameters. */
  async function list<T extends Table>(t: T, where?: string, ...params: (string | number)[]): Promise<Tables[T][]> {
    const sql = `SELECT data FROM ${t}${where ? ` WHERE ${numbered(where)}` : ''}${ORDER[t] ? ` ORDER BY ${ORDER[t]}` : ''}`;
    return (await rows<Doc>(sql, params)).map((r) => r.data as Tables[T]);
  }
  async function put<T extends Table>(t: T, o: Tables[T]) {
    writeCount++;
    const cols = COLUMNS[t](o);
    const names = Object.keys(cols);
    const data = JSON.stringify(o);
    if (t === 'users') {
      // users are inserted only through createUser (needs a password hash)
      const sets = [...names.map((n, i) => `${n} = $${i + 1}`), `data = $${names.length + 1}::jsonb`];
      await rows(`UPDATE users SET ${sets.join(', ')} WHERE id = $${names.length + 2}`, [...names.map((n) => cols[n]), data, o.id]);
      return;
    }
    const all = ['id', ...names, 'data'];
    const values = all.map((n, i) => (n === 'data' ? `$${i + 1}::jsonb` : `$${i + 1}`));
    await rows(`INSERT INTO ${t} (${all.join(', ')}) VALUES (${values.join(', ')})
      ON CONFLICT (id) DO UPDATE SET ${[...names, 'data'].map((n) => `${n} = excluded.${n}`).join(', ')}`,
    [o.id, ...names.map((n) => cols[n]), data]);
  }
  async function del(t: Table, id: string) { writeCount++; await rows(`DELETE FROM ${t} WHERE id = $1`, [id]); }

  async function createUser(u: User, passwordHash: string) {
    writeCount++;
    await rows('INSERT INTO users (id, email, role, password_hash, data) VALUES ($1, $2, $3, $4, $5::jsonb)', [u.id, u.email, u.role, passwordHash, JSON.stringify(u)]);
  }
  async function userByEmail(email: string) {
    const [r] = await rows<{ data: unknown; password_hash: string }>('SELECT data, password_hash FROM users WHERE lower(email) = lower($1)', [email]);
    return r ? { user: r.data as User, hash: r.password_hash } : undefined;
  }
  async function count(t: Table) { return (await rows<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${t}`))[0].n; }

  /** Run fn atomically, one writer at a time. Nested calls join the outer transaction. */
  async function tx<R>(fn: () => Promise<R>): Promise<R> {
    await ready();
    if (txConn.getStore()) return fn();
    return driver.transaction(async (q) => {
      await q.query('SELECT pg_advisory_xact_lock($1)', [WRITE_LOCK]);
      return txConn.run(q, fn);
    });
  }
  /** Returns the next number of a counter (starting at `start`) and advances it, atomically. */
  async function nextSeq(key: string, start: number) {
    const [r] = await rows<{ value: string }>(`INSERT INTO meta (key, value) VALUES ($1, $2)
      ON CONFLICT (key) DO UPDATE SET value = (meta.value::bigint + 1)::text RETURNING value`, [key, String(start + 1)]);
    return Number(r.value) - 1;
  }
  async function setMeta(key: string, value: string) {
    await rows('INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);
  }
  async function ping() { return (await rows<{ ok: number }>('SELECT 1 AS ok'))[0]?.ok === 1; }
  /** Escape hatch for tests and scripts: a parameterised query ($1..$n). */
  const query = rows;

  return { get, list, put, del, createUser, userByEmail, count, tx, nextSeq, setMeta, ping, query, ready, writes: () => writeCount, kind: driver.kind, close: () => driver.close() };
}

export type Repo = ReturnType<typeof createRepo>;
