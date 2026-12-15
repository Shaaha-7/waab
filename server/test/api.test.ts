import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/config';
import { createApp } from '../src/app';
import { createLogger } from '../src/logger';
import { seedDemo } from '../src/seedDb';
import { backupNow } from '../src/backup';
import { DatabaseSync } from '../src/db';
import { createJobs } from '../src/jobs';
import { runReminders } from '../src/reminders';

const PW = 'waab-demo-2026';
const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const silent = createLogger('silent');

async function makeApp(env: Record<string, string> = {}) {
  const cfg = loadConfig({ NODE_ENV: 'test', DB_PATH: ':memory:', LOG_LEVEL: 'silent', SEED_DEMO: 'true', METRICS_TOKEN: 'test-metrics-token-123', AUTH_RATE_LIMIT_MAX: '50', ...env });
  const made = createApp(cfg, silent);
  await seedDemo(made.ctx.repo, PW, silent, 4);
  return made;
}
async function signIn(app: Parameters<typeof request.agent>[0], email: string) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: PW }).expect(200);
  return agent;
}

let A: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { A = await makeApp(); });
afterAll(() => A.close());

describe('system', () => {
  it('health check reports the database', async () => {
    const r = await request(A.app).get('/api/health').expect(200);
    expect(r.body).toMatchObject({ status: 'ok', db: true });
  });
  it('sets security headers and a request id', async () => {
    const r = await request(A.app).get('/api/health');
    expect(r.headers['content-security-policy']).toContain("default-src 'self'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-request-id']).toMatch(/^[\w-]{8,}$/);
  });
  it('echoes a valid incoming request id', async () => {
    const r = await request(A.app).get('/api/health').set('x-request-id', 'trace-abc-12345');
    expect(r.headers['x-request-id']).toBe('trace-abc-12345');
  });
  it('metrics need the token', async () => {
    await request(A.app).get('/api/metrics').expect(401);
    const r = await request(A.app).get('/api/metrics').set('Authorization', 'Bearer test-metrics-token-123').expect(200);
    expect(r.text).toContain('waab_http_requests_total');
    expect(r.text).toContain('waab_http_request_duration_seconds_bucket');
  });
  it('unknown routes and malformed JSON return safe errors', async () => {
    const nf = await request(A.app).get('/api/nope').expect(404);
    expect(nf.body).toMatchObject({ error: { code: 'not_found' } });
    expect(nf.body.requestId).toBeTruthy();
    const bad = await request(A.app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":').expect(400);
    expect(bad.body.error.code).toBe('validation');
    expect(JSON.stringify(bad.body)).not.toMatch(/at .*\.ts/); // no stack traces
  });
});

describe('authentication', () => {
  it('validates registration input', async () => {
    const r = await request(A.app).post('/api/auth/register').send({ name: 'X', email: 'not-an-email', password: '123', phone: 'abc', role: 'grower' }).expect(400);
    expect(r.body.error.fields).toEqual(expect.arrayContaining(['name', 'email', 'password', 'phone']));
  });
  it('never lets anyone self-register as admin', async () => {
    await request(A.app).post('/api/auth/register').send({ name: 'Eve Admin', email: 'eve@x.ae', password: 'longpassword', phone: '+971500000000', role: 'admin' }).expect(400);
  });
  it('registers with an httpOnly session cookie and stores no plain password', async () => {
    const r = await request(A.app).post('/api/auth/register').send({ name: 'New Grower', email: 'New@Grower.ae', password: 'longpassword', phone: '+971 50 123 4567', role: 'grower' }).expect(201);
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/waab_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(r.body.user.email).toBe('new@grower.ae');
    const row = A.ctx.repo.raw.prepare('SELECT password_hash, data FROM users WHERE email = ?').get('new@grower.ae') as { password_hash: string; data: string };
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
    expect(row.data).not.toContain('longpassword');
    await request(A.app).post('/api/auth/register').send({ name: 'Dup', email: 'new@grower.ae', password: 'longpassword', phone: '+971501234567', role: 'owner' }).expect(409);
  });
  it('uses one generic message for a wrong password and an unknown email', async () => {
    const a = await request(A.app).post('/api/auth/login').send({ email: 'maryam@waab.ae', password: 'wrong-password' }).expect(401);
    const b = await request(A.app).post('/api/auth/login').send({ email: 'nobody@waab.ae', password: 'wrong-password' }).expect(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  it('rejects a tampered session token', async () => {
    await request(A.app).get('/api/auth/me').set('Cookie', 'waab_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1LWFkbWluIn0.forged').expect(401);
  });
});

describe('role-based access control (server-side)', () => {
  it('anonymous users cannot write', async () => {
    await request(A.app).post('/api/bookings').send({}).expect(401);
    await request(A.app).post('/api/admin/notices').send({}).expect(401);
  });
  it('a grower cannot use admin or owner endpoints', async () => {
    const g = await signIn(A.app, 'maryam@waab.ae');
    await g.post('/api/admin/spaces/s-hamra/review').send({ approve: true }).expect(403);
    await g.patch('/api/admin/users/u-owner').send({ suspended: true }).expect(403);
    await g.post('/api/bookings/WB-1018/decision').send({ approve: true }).expect(403);
  });
  it('an owner cannot book or decide another owner’s booking', async () => {
    const o2 = await signIn(A.app, 'fatima@waab.ae');
    await o2.post('/api/bookings').send({ spaceId: 's-sidr', plotIds: ['p6'], months: 1, start: new Date().toISOString().slice(0, 10) }).expect(403);
    await o2.post('/api/bookings/WB-1018/decision').send({ approve: true }).expect(403); // belongs to u-owner
  });
  it('an owner cannot edit another owner’s space', async () => {
    const o2 = await signIn(A.app, 'fatima@waab.ae');
    await o2.put('/api/spaces/s-sidr').send({
      name: { ar: 'س', en: 'S' }, description: { ar: '', en: '' }, emirate: 'abudhabi', city: { ar: 'ع', en: 'A' }, lat: 24.2, lng: 55.7,
      totalArea: 800, cols: 2, rows: 2, price: 100, off: [], facilities: ['water'], photos: [],
    }).expect(403);
  });
});

describe('data scoping', () => {
  it('visitors only see published spaces and no private data', async () => {
    const r = await request(A.app).get('/api/bootstrap').expect(200);
    expect(r.body.me).toBeNull();
    expect(r.body.db.spaces.every((s: { status: string }) => s.status === 'published')).toBe(true);
    expect(r.body.db.bookings).toHaveLength(0);
    expect(r.body.db.users.every((u: { email: string; phone: string }) => !u.email && !u.phone)).toBe(true);
  });
  it('a grower sees only their own bookings and nobody else’s contact details', async () => {
    const g = await signIn(A.app, 'maryam@waab.ae');
    const r = await g.get('/api/bootstrap').expect(200);
    expect(r.body.db.bookings.every((b: { growerId: string }) => b.growerId === 'u-grower')).toBe(true);
    const others = r.body.db.users.filter((u: { id: string }) => u.id !== 'u-grower');
    expect(others.every((u: { email: string }) => u.email === '')).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain('password');
  });
});

describe('booking flow', () => {
  const start = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);

  it('validates booking input', async () => {
    const g = await signIn(A.app, 'maryam@waab.ae');
    await g.post('/api/bookings').send({ spaceId: 's-sidr', plotIds: ['p6'], months: 13, start }).expect(400);
    await g.post('/api/bookings').send({ spaceId: 's-sidr', plotIds: ['p6'], months: 3, start: '2020-01-01' }).expect(400);
    await g.post('/api/bookings').send({ spaceId: "s-sidr' OR 1=1 --", plotIds: ['p6'], months: 3, start }).expect(400);
    await g.post('/api/bookings').send({ spaceId: 's-hamra', plotIds: ['p0'], months: 3, start }).expect(404); // not published
  });

  it('runs request → approve → sign → pay, and blocks double booking', async () => {
    const g = await signIn(A.app, 'maryam@waab.ae');
    const g2 = await signIn(A.app, 'omar@waab.ae');
    const owner = await signIn(A.app, 'abdulla@waab.ae');

    const r = await g.post('/api/bookings').send({ spaceId: 's-sidr', plotIds: ['p6'], months: 2, start }).expect(201);
    const id = r.body.booking.id as string;
    expect(r.body.booking).toMatchObject({ status: 'requested', monthly: 150, total: 300 });

    // the same plot cannot be taken twice
    await g2.post('/api/bookings').send({ spaceId: 's-sidr', plotIds: ['p6'], months: 1, start }).expect(409);
    // another grower cannot sign or pay it
    await g2.post(`/api/bookings/${id}/cancel`).expect(403);

    await g.post(`/api/bookings/${id}/sign`).send({ signature: SIG }).expect(409); // not approved yet
    await owner.post(`/api/bookings/${id}/decision`).send({ approve: true }).expect(200);
    await owner.post(`/api/bookings/${id}/decision`).send({ approve: true }).expect(409); // already decided

    await g.post(`/api/bookings/${id}/sign`).send({ signature: 'data:image/svg+xml;base64,PHN2Zz4=' }).expect(400); // png only
    await g.post(`/api/bookings/${id}/pay`).send({ method: 'card' }).expect(409); // must sign first
    await g.post(`/api/bookings/${id}/sign`).send({ signature: SIG }).expect(200);
    await g.post(`/api/bookings/${id}/pay`).send({ method: 'bitcoin' }).expect(400);
    await g.post(`/api/bookings/${id}/pay`).send({ method: 'card' }).expect(200);

    const b = A.ctx.repo.get('bookings', id)!;
    expect(b.status).toBe('active');
    expect(A.ctx.repo.get('spaces', 's-sidr')!.plots.find((p) => p.id === 'p6')!.status).toBe('rented');
    const pay = A.ctx.repo.list('payments', 'booking_id = ?', id)[0];
    expect(pay).toMatchObject({ amount: 300, fee: 30, status: 'paid' });

    // the owner was notified
    const ownerBoot = await owner.get('/api/bootstrap');
    expect(ownerBoot.body.db.notices.some((n: { title: string }) => n.title.includes(id))).toBe(true);
  });

  it('admin refund cancels the booking and frees the plots', async () => {
    const admin = await signIn(A.app, 'team@waab.ae');
    const p = A.ctx.repo.list('payments').find((x) => x.bookingId === 'WB-1015')!;
    await admin.post(`/api/admin/payments/${p.id}/refund`).expect(200);
    await admin.post(`/api/admin/payments/${p.id}/refund`).expect(409);
    expect(A.ctx.repo.get('bookings', 'WB-1015')!.status).toBe('cancelled');
  });
});

describe('ratings and reviews', () => {
  it('a grower can review a rented space once, and the rating is recalculated', async () => {
    const g = await signIn(A.app, 'maryam@waab.ae');
    const before = A.ctx.repo.get('spaces', 's-sidr')!;
    expect(before.reviews).toBe(2); // seeded: 5 + 5
    await g.post('/api/bookings/WB-1019/review').send({ stars: 5 }).expect(409); // only approved, not rented yet
    await g.post('/api/bookings/WB-1012/review').send({ stars: 6 }).expect(400);
    await g.post('/api/bookings/WB-1012/review').send({ stars: 2, comment: '  Too windy\u0000 ' }).expect(201);
    await g.post('/api/bookings/WB-1012/review').send({ stars: 5 }).expect(409); // once per booking
    const after = A.ctx.repo.get('spaces', 's-sidr')!;
    expect(after).toMatchObject({ rating: 4, reviews: 3 });
    const pub = await request(A.app).get('/api/bootstrap');
    const mine = pub.body.db.reviews.find((r: { bookingId: string }) => r.bookingId === 'WB-1012');
    expect(mine).toMatchObject({ stars: 2, comment: 'Too windy' });
    // the reviewer's name is shown, never their contact details
    const author = pub.body.db.users.find((u: { id: string }) => u.id === 'u-grower');
    expect(author).toMatchObject({ name: expect.any(String), email: '', phone: '' });
  });
  it('only the people on the booking can review it', async () => {
    const other = await signIn(A.app, 'omar@waab.ae');
    await other.post('/api/bookings/WB-1012/review').send({ stars: 1 }).expect(403);
    const otherOwner = await signIn(A.app, 'fatima@waab.ae');
    await otherOwner.post('/api/bookings/WB-1012/review').send({ stars: 1 }).expect(403);
    await request(A.app).post('/api/bookings/WB-1012/review').send({ stars: 1 }).expect(401);
  });
  it('an owner rates the grower; other owners see it, visitors do not', async () => {
    const owner = await signIn(A.app, 'abdulla@waab.ae');
    await owner.post('/api/bookings/WB-1012/review').send({ stars: 3, comment: 'OK' }).expect(201);
    expect(A.ctx.repo.get('users', 'u-grower')).toMatchObject({ rating: 4, reviews: 2 }); // seeded 5 + 3
    const pub = await request(A.app).get('/api/bootstrap');
    expect(pub.body.db.reviews.some((r: { about: string }) => r.about === 'grower')).toBe(false);
    const grower = await signIn(A.app, 'maryam@waab.ae');
    const gb = await grower.get('/api/bootstrap');
    expect(gb.body.db.reviews.filter((r: { about: string; toId: string }) => r.about === 'grower' && r.toId === 'u-grower')).toHaveLength(2);
  });
  it('the Wa\u2019ab team can hide a review, which removes it from the rating and from public view', async () => {
    const admin = await signIn(A.app, 'team@waab.ae');
    const g = await signIn(A.app, 'maryam@waab.ae');
    const rv = A.ctx.repo.list('reviews').find((r) => r.bookingId === 'WB-1012' && r.about === 'space')!;
    await g.patch(`/api/admin/reviews/${rv.id}`).send({ hidden: true }).expect(403);
    await admin.patch(`/api/admin/reviews/${rv.id}`).send({ hidden: true }).expect(200);
    expect(A.ctx.repo.get('spaces', 's-sidr')).toMatchObject({ rating: 5, reviews: 2 });
    const pub = await request(A.app).get('/api/bootstrap');
    expect(pub.body.db.reviews.some((r: { id: string }) => r.id === rv.id)).toBe(false);
    // the author still sees their own review (and can't post a second one)
    const gb = await g.get('/api/bootstrap');
    expect(gb.body.db.reviews.some((r: { id: string }) => r.id === rv.id)).toBe(true);
  });
});

describe('reminders and rental lifecycle', () => {
  it('sends each reminder once, ends finished rentals and expires stale requests', async () => {
    const R = await makeApp();
    const { repo } = R.ctx;
    const day = 864e5;
    const at = (d: number) => new Date(Date.now() + d * day);
    const notes = (to: string) => repo.list('notices', 'target = ?', to).map((n) => n.title).join(' | ');

    // +3 days: WB-1018 (requested 1 day ago) waits on the owner; WB-1019 (approved) waits on the grower
    runReminders(R.ctx, at(3));
    expect(repo.get('bookings', 'WB-1018')!.reminders).toContain('respond');
    expect(repo.get('bookings', 'WB-1019')!.reminders).toContain('sign');
    expect(notes('u-owner')).toContain('Request waiting for you');
    expect(notes('u-grower')).toContain('ready to sign');
    expect(runReminders(R.ctx, at(3)).reminders).toBe(0); // never twice

    // +66 days: WB-1015 (3 months from 20 days ago) ends within a week; unconfirmed bookings have expired
    runReminders(R.ctx, at(66));
    expect(repo.get('bookings', 'WB-1015')!.reminders).toContain('ending');
    for (const id of ['WB-1018', 'WB-1019', 'WB-1020']) expect(repo.get('bookings', id)!.status).toBe('cancelled');
    expect(repo.get('spaces', 's-sidr')!.plots.find((p) => p.id === 'p5')!.status).toBe('available');

    // +80 days: WB-1015 is over: completed, plot freed, both asked for a review
    runReminders(R.ctx, at(80));
    expect(repo.get('bookings', 'WB-1015')!.status).toBe('completed');
    expect(repo.get('spaces', 's-nakheel')!.plots.find((p) => p.id === 'p4')!.status).toBe('available');
    expect(notes('u-grower2')).toContain('Rental finished');
    expect(repo.get('bookings', 'WB-1012')!.status).toBe('active'); // still running
    R.close();
  });
});

describe('admin moderation', () => {
  it('publishing a listing makes it public; sending back requires a note', async () => {
    const admin = await signIn(A.app, 'team@waab.ae');
    await admin.post('/api/admin/spaces/s-falaj/review').send({ approve: false }).expect(400);
    await admin.post('/api/admin/spaces/s-hamra/review').send({ approve: true }).expect(200);
    const pub = await request(A.app).get('/api/bootstrap');
    expect(pub.body.db.spaces.some((s: { id: string }) => s.id === 's-hamra')).toBe(true);
  });
  it('a suspended user is cut off immediately, and admins cannot be suspended', async () => {
    const admin = await signIn(A.app, 'team@waab.ae');
    const sara = await signIn(A.app, 'sara@waab.ae');
    await sara.get('/api/auth/me').expect(200);
    await admin.patch('/api/admin/users/u-grower3').send({ suspended: true }).expect(200);
    await sara.get('/api/auth/me').expect(401);
    await request(A.app).post('/api/auth/login').send({ email: 'sara@waab.ae', password: PW }).expect(401);
    await admin.patch('/api/admin/users/u-admin').send({ suspended: true }).expect(403);
  });
  it('strips control characters and unknown fields', async () => {
    const admin = await signIn(A.app, 'team@waab.ae');
    await admin.post('/api/admin/notices').send({ to: 'all', title: '  Hello\u0000\u0007 ', body: 'x', isAdmin: true }).expect(201);
    const n = A.ctx.repo.list('notices').find((x) => x.title.startsWith('Hello'))!;
    expect(n.title).toBe('Hello');
    expect(n).not.toHaveProperty('isAdmin');
  });
});

describe('CSRF and abuse protection', () => {
  it('blocks writes from another origin', async () => {
    await request(A.app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: 'maryam@waab.ae', password: PW }).expect(403);
  });
  it('accepts writes from the server\u2019s own origin', async () => {
    const r = await request(A.app).post('/api/auth/login').set('Host', 'waab-demo.example').set('Origin', 'http://waab-demo.example').send({ email: 'maryam@waab.ae', password: PW });
    expect(r.status).toBe(200);
  });
  it('rate-limits repeated failed logins', async () => {
    const B = await makeApp({ AUTH_RATE_LIMIT_MAX: '3' });
    for (let i = 0; i < 3; i++) await request(B.app).post('/api/auth/login').send({ email: 'maryam@waab.ae', password: 'nope-nope' }).expect(401);
    const r = await request(B.app).post('/api/auth/login').send({ email: 'maryam@waab.ae', password: 'nope-nope' }).expect(429);
    expect(r.body.error.code).toBe('rate_limited');
    B.close();
  });
  it('rejects oversized payloads', async () => {
    const g = await signIn(A.app, 'maryam@waab.ae');
    await g.post('/api/complaints').send({ subject: 'Big', body: 'x'.repeat(5 * 1024 * 1024) }).expect(413);
  });
});

describe('feature flags', () => {
  it('payments can be switched off without a deploy', async () => {
    const C = await makeApp({ FLAGS: 'signup' });
    const g = await signIn(C.app, 'maryam@waab.ae');
    const owner = await signIn(C.app, 'abdulla@waab.ae');
    const start = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    const id = (await g.post('/api/bookings').send({ spaceId: 's-sidr', plotIds: ['p7'], months: 1, start }).expect(201)).body.booking.id;
    await owner.post(`/api/bookings/${id}/decision`).send({ approve: true }).expect(200);
    await g.post(`/api/bookings/${id}/sign`).send({ signature: SIG }).expect(200);
    const r = await g.post(`/api/bookings/${id}/pay`).send({ method: 'card' }).expect(503);
    expect(r.body.error.code).toBe('disabled');
    C.close();
  });
});

describe('operations', () => {
  it('backs up to a file that passes integrity check and can be read', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'waab-bk-'));
    const r = backupNow(A.ctx.repo.raw, dir, 2);
    const copy = new DatabaseSync(r.file, { readOnly: true });
    expect((copy.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check).toBe('ok');
    expect((copy.prepare('SELECT COUNT(*) n FROM users').get() as { n: number }).n).toBeGreaterThan(5);
    copy.close();
    // retention keeps only the newest N
    await new Promise((res) => setTimeout(res, 5)); backupNow(A.ctx.repo.raw, dir, 2);
    await new Promise((res) => setTimeout(res, 5)); backupNow(A.ctx.repo.raw, dir, 2);
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(dir).filter((f) => f.endsWith('.db'))).toHaveLength(2);
    rmSync(dir, { recursive: true, force: true });
  });
  it('background jobs retry with backoff until they succeed', async () => {
    const jobs = createJobs(silent, { baseDelayMs: 5, maxAttempts: 4 });
    let calls = 0;
    const done = new Promise<void>((resolve) => jobs.register('flaky', async () => { calls++; if (calls < 3) throw new Error('boom'); resolve(); }));
    jobs.enqueue('flaky', {});
    await done;
    expect(calls).toBe(3);
    expect(jobs.stats().retried).toBe(2);
    jobs.stop();
  });
  it('refuses unsafe production config', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), SEED_DEMO: 'true' })).toThrow(/SEED_DEMO/);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40) }).SEED_DEMO).toBe(false);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), SEED_DEMO: 'true', DEMO_SITE: 'true' }).SEED_DEMO).toBe(true);
  });
});
