# Production checklist: results

Checked on 15 Dec 2026 against `main` and https://waab-demo.onrender.com. ✅ done and verified · ⚠️ fine for the demo, must change before real users · ⏳ not done yet

## 1. Scalability and load

| Item | Status | Evidence |
|---|---|---|
| Baseline, then 2-3x peak | ✅ | Local production build, `npm run loadtest`: **50 users / 5 min**: 16,452 requests, p50 16 ms, p95 28 ms, p99 32 ms, 0 errors. **150 users (3x)**: 154 req/s, p95 28 ms, 0 errors. Live demo baseline (5 users, 60 s): p95 263 ms (mostly network distance to Frankfurt), 0 errors |
| Memory under load | ✅ | Rose 93 → 207 MB, then flat through the 3x run (no leak). Render's smallest plan has 512 MB |
| Cold starts / spin-down | ⚠️ | Free plan sleeps after 15 min idle; the first visit then takes about a minute. Any paid plan (Starter and up) never sleeps: switch `plan:` in `render.yaml` |
| Database connection pooling | ✅ n/a | SQLite runs inside the server process: no connection limit to exhaust. The trade-off is the next row |
| Stateless instances | ⚠️ | Sessions are signed cookies (stateless) and photos live in the database, not loose files. But the database file itself is on the instance's disk: the free demo has **no persistent disk, so data resets on every deploy**. Real users need either a Render persistent disk (paid plan, one instance) or moving to managed PostgreSQL to run several instances |
| Abort thresholds | ✅ | Built into `loadtest/run.mjs` (5xx > 5% for 2 min, or p99 > 5x baseline) |

The test machine is stronger than a Render instance (the free plan has 0.1 CPU), so expect lower numbers there; re-run the baseline against the paid plan before launch.

## 2. Security

| Item | Status | Evidence |
|---|---|---|
| HSTS | ✅ | `max-age=31536000; includeSubDomains` |
| CSP | ✅ | `default-src 'self'`, no inline scripts, `frame-ancestors 'none'`, `object-src 'none'` |
| X-Content-Type-Options | ✅ | `nosniff` |
| X-Frame-Options | ✅ | `DENY` |
| Referrer-Policy | ✅ | `no-referrer` (stricter than `strict-origin-when-cross-origin`) |
| Permissions-Policy | ✅ | camera, microphone, location, payment APIs off |
| Session cookie | ✅ | `HttpOnly; Secure; SameSite=Lax`, nothing in localStorage. Lax is needed so growers stay signed in when Stripe sends them back |
| Cross-site requests | ✅ | Writes from another origin get 403 |
| Rate limiting | ✅ | Auth 10 / 15 min per IP, API 300 / 15 min per IP (tested) |
| RBAC and IDOR | ✅ | Tests: grower vs admin/owner routes, owner vs another owner's booking and space, and grower vs another grower's booking on every route (cancel, sign, pay, confirm, crop, logs, review, complaint); nothing changes |
| Server-side validation | ✅ | zod schema on every route; parameterised SQL only |
| Dependency audit | ✅ | `npm audit --omit=dev`: 0 vulnerabilities, run in CI on every push |
| Payments | ✅ | Booking activates only after Stripe confirms (signed webhook or server re-check); amount, currency and booking must match; live keys refused on the demo. Real Stripe test payment and refund verified |
| OWASP ZAP baseline scan | ✅ | Runs in CI on every push against the running app: 62 checks pass, 0 failures. 4 warnings reviewed and recorded with reasons in `.zap/rules.tsv`; any new warning fails CI |

## 3. Functional, API, frontend

| Item | Status | Evidence |
|---|---|---|
| API tests | ✅ | 42 tests (supertest): auth, malformed JSON, missing fields, tampered token, 400/401/403/404, booking → sign → pay, Stripe webhook signatures, reviews, reminders, backups |
| End-to-end in a browser | ✅ | Playwright on every push: new grower signs up → books → owner approves → sign → pay → review; language switch; sign-in protection |
| Core Web Vitals (live) | ✅ | LCP 1.1 s, CLS 0.004, 107 KB total over 5 requests, Brotli, hashed assets cached 1 year |
| Accessibility | ✅ | axe-core WCAG 2.1 A/AA on 15 screens in Arabic and English: no serious or critical issues (contrast, ARIA roles and labels fixed); keyboard-only sign-in tested |
| Cross-browser and mobile | ✅ | The same journey passes in Chromium, Firefox, WebKit (Safari's engine), Pixel 7 and iPhone 14 sizes |

## 4. Operations

| Item | Status | Evidence |
|---|---|---|
| Health check | ✅ | `/api/health` checks the database; Render uses it before routing traffic |
| Generic errors, private stack traces | ✅ | Clients get `{ error: { code, message }, requestId }`; full stack is logged with the same request id |
| Error tracking / alerts | ✅ | Sentry for server 500s and browser crashes (route, request id, user id; no personal data), switched on by `SENTRY_DSN`. Plus the error-spike webhook and `/metrics` |
| Backups | ⚠️ | `VACUUM INTO` backups with retention and an integrity-checked restore script, tested end to end (backup → restore → app boots with all data). Off on the demo (no disk). Point-in-time recovery needs managed PostgreSQL |
| Rollback | ✅ | One click in Render (Events > Rollback); see RUNBOOK |
