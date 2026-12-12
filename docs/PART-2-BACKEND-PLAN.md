# Part 2: Production backend (done 12 Dec 2026)

Goal: replace the browser-only demo data with a real server that meets the production checklist (security, observability, reliability, testing/CI, operations). The screens from Part 1 stay as they are; only `src/store.tsx` is rewired to call the API.

## Stack

- **Server:** Node 24 + Express 4 + TypeScript (run with `tsx`), in `server/`.
- **Database:** SQLite through the built-in `node:sqlite` (no native build), WAL mode. The data access layer is written so it can move to PostgreSQL later.
- **Already installed:** express, helmet, express-rate-limit, zod, bcryptjs, jsonwebtoken, pino, pino-http, cookie-parser.
- **To install:** tsx, vitest, supertest, @types/*, concurrently. Yesterday's attempt hit an npm peer-version conflict (vitest vs vite 5); pin `vitest@2`.

## 1. Security & access control

- [x] **Validation:** a zod schema on every route (body, params, query); unknown fields removed; length limits; control characters stripped; image data URLs limited to jpeg/png/webp, ≤ 400 KB each, max 6; signature ≤ 200 KB; JSON body limit 4 MB.
- [x] **Authentication:** bcrypt (cost 12) password hashes; JWT in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production), 7-day expiry; the user is reloaded on every request so suspended users are cut off at once.
- [x] **RBAC on the server:** `requireAuth` + `requireRole('grower' | 'owner' | 'admin')`, plus ownership checks (an owner can only decide their own bookings; a grower can only sign or pay their own; only admins review listings).
- [x] **Data scoping:** each role only receives what it may see (growers never see other users' emails or phones; password hashes are never sent).
- [x] **CSRF:** SameSite cookie + an Origin check on writes + JSON-only bodies.
- [x] **Headers:** helmet with a CSP that allows Google Fonts and `data:` images.
- [x] **Secrets:** `.env` (git-ignored) + `.env.example`; config validated by zod at startup; the server refuses to start in production with a default `JWT_SECRET`.
- [x] **Safe errors:** an `AppError` with a public code/message; the client gets `{ error: { code, message }, requestId }`; full stack traces go only to the logs.
- [x] **Demo seeding** only when `SEED_DEMO=true`, never in production.

## 2. Observability

- [x] **Structured JSON logs** (pino) with a request ID per request (accepts an incoming `x-request-id`, returned in the response header); passwords, cookies and auth headers are redacted.
- [x] `GET /api/health`: liveness and database check.
- [x] `GET /api/metrics`: Prometheus format (requests by route/status, latency histogram, 5xx count, memory, uptime), protected by `METRICS_TOKEN`.
- [x] **Alerting:** when 5xx errors in a 5-minute window pass a threshold, post to `ALERT_WEBHOOK_URL` (Slack-compatible), with a cooldown.
- [x] Optional `SENTRY_DSN` hook documented.

## 3. Reliability & performance

- [x] **Indexes** on foreign keys and status columns (`spaces(owner_id,status)`, `bookings(grower_id)`, `bookings(owner_id,status)`, `payments(booking_id)`, unique `users(email)`).
- [x] **Atomic booking:** plot availability is checked and reserved in one transaction; a double booking returns 409.
- [x] **Job queue** (in-process) for emails, alerts and exports, with retries, exponential backoff and timeouts. Documented upgrade path to BullMQ + Redis.
- [x] **Caching:** public listings cached in memory and invalidated on change; `Cache-Control`/ETag on public reads; hashed static assets cached long-term.
- [x] **Backups:** scheduled `VACUUM INTO backups/waab-<timestamp>.db`, keeping the last N; `npm run backup` and `npm run restore -- <file>`; restore steps in the runbook and tested by a test.
- [x] **Graceful shutdown** on SIGTERM (stop accepting connections, drain, close the database).

## 4. Testing, CI/CD & releases

- [x] **API tests** (vitest + supertest, in-memory database): register/login, wrong password, RBAC denials (a grower calling admin routes gets 403), validation 400s, the full booking flow (request → approve → sign → pay → active), 409 on double booking, suspended user blocked, rate limit, backup/restore.
- [x] **GitHub Actions** `ci.yml`: install → type-check → test → build on every push and pull request.
- [x] **Feature flags** from the `FLAGS` environment variable (`payments`, `signup`, `guidance`, ...); `GET /api/flags`; enforced on the server (for example, pay returns 503 when `payments` is off).
- [x] A Dockerfile for a repeatable deploy.

## 5. Code quality, UX & operations

- [x] **Rate limiting:** global (300 requests / 15 min / IP) and strict on auth (10 / 15 min).
- [x] `docs/ARCHITECTURE.md`, `docs/API.md` (all endpoints and roles), `docs/RUNBOOK.md` (deploy, rotate secrets, restore a backup, respond to alerts).
- [x] Frontend: an error boundary, loading states, API errors shown as toasts.

## API (draft)

| Method | Path | Role |
|---|---|---|
| POST | /api/auth/register, /login, /logout · GET /api/me | public / any |
| GET | /api/bootstrap (data scoped to the caller's role) | any (public data when signed out) |
| POST | /api/bookings · /:id/cancel · /:id/sign · /:id/pay · PATCH /:id/crop · POST /:id/logs | grower (own) |
| POST | /api/bookings/:id/decision | owner (own) |
| POST · PUT | /api/spaces · /api/spaces/:id | owner (own) |
| POST | /api/complaints · /api/questions | signed in |
| POST | /api/notices/read | signed in |
| POST | /api/admin/spaces/:id/review · /payments/:id/refund · /complaints/:id/resolve · /notices · /advisors · /articles · /questions/:id/answer | admin |
| PATCH · DELETE | /api/admin/users/:id · /advisors/:id · /articles/:id | admin |
| GET | /api/health · /api/metrics · /api/flags | public / token |

## Still out of scope after Part 2 (needs a business decision)

- A real payment provider (for example Network International, Telr, Stripe UAE) and its merchant account.
- UAE Pass / Emirates ID verification for identity and legally binding e-signature.
- Email/SMS provider (for example SES, Twilio) and production hosting choice.
- The government authority's role in contract approval (shown in the poster as جهة حكومية): who, and what they sign off.
