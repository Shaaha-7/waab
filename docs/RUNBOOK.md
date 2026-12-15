# Runbook

## Deploy

1. CI must be green (type-check, tests, build, audit).
2. Build the image: `docker build -t waab:<version> .`
3. Run with secrets from your secret manager. `DATABASE_URL` is the Neon branch's **pooled** connection string (`?sslmode=require`):
   ```
   docker run -d --name waab -p 8787:8787 \
     -e DATABASE_URL=... -e JWT_SECRET=... -e APP_ORIGIN=https://app.waab.ae -e TRUST_PROXY=true \
     -e METRICS_TOKEN=... -e ALERT_WEBHOOK_URL=... waab:<version>
   ```
   On start the server applies pending migrations (under a lock, so several instances can start together) and refuses to run if the database is unreachable.
4. Check `GET /api/health` returns `{"status":"ok","db":true}`.
5. Roll back = run the previous image tag. Migrations only add, so older code still runs on the newer schema.

Put the app behind HTTPS (load balancer or reverse proxy) and set `TRUST_PROXY=true` so rate limits see real client IPs. More than one instance is fine for the database; the in-process job queue and rate limits are per instance.

## Free public demo (Render)

`render.yaml` describes a free demo service (`waab-demo`, Frankfurt) built from the Dockerfile on every push to `main`.

1. Sign in at render.com with GitHub and allow access to the `waab` repository.
2. **New > Blueprint**, pick the `waab` repo, and apply. Render creates the random `JWT_SECRET` itself.
3. After the first build (a few minutes), open the `https://waab-demo….onrender.com` address it shows.

4. **Database:** in the Neon console open the branch, **Connect**, choose **Pooled connection**, copy the string, and paste it in Render as `DATABASE_URL` (**waab-demo > Environment**). Save; Render redeploys. The first boot creates the tables and seeds the demo data once.

Demo limits: data persists in Neon (demo data is seeded only into an empty database, so visitors' changes stay until you reset it; see Backups and restore), the service sleeps after ~15 minutes idle (the next visit takes about a minute), and the demo accounts are public. `DEMO_SITE=true` is what lets demo data run in production mode; never set it for real users.

## Payments (Stripe)

Without `STRIPE_SECRET_KEY` the app uses the demo checkout. To take card / Apple Pay payments through Stripe:

1. Create a Stripe account (free) and stay in **Test mode**. Under **Developers > API keys** copy the **Secret key** (`sk_test_…`).
2. Under **Developers > Webhooks > Add endpoint**: URL `https://<your-site>/api/webhooks/stripe`, events `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Copy its **Signing secret** (`whsec_…`).
3. Put both in the environment (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`): Render dashboard > waab-demo > Environment, or `.env` locally. Never commit them or paste them in chat.
4. Test with card `4242 4242 4242 4242`, any future expiry, any CVC.

How a payment works: Pay → Stripe Checkout → Stripe confirms (signed webhook, and the server re-checks the session when the grower returns) → booking `active`. Amount and currency must equal the booking, otherwise nothing is activated and an error is logged (`paid session could not be applied`) for a manual refund. Refunds from the admin panel go back to the card through Stripe first.

Live keys (`sk_live_…`) are refused unless `NODE_ENV=production` with no demo data. Paying owners their share (Stripe Connect) is a later step: today Wa'ab collects the full amount and pays owners outside the app.

## Roll back a bad deploy

Render keeps every deploy: **waab-demo > Events**, pick the last good deploy, **Rollback**. That only changes code; the database stays as it is (migrations only add, so older code still runs on it). To undo a code change for good, `git revert` the commit and push.

## Load testing

`npm run loadtest -- <base-url> [timeScale] [userScale]` runs the same profile as `loadtest/k6.js` (ramp to 20 users, 50 users sustained, ramp down) with no extra tools, and stops early if 5xx > 5% for 2 minutes or p99 > 5x the baseline. `userScale 3` is the 3x stress test. If you have k6: `k6 run -e BASE=<url> loadtest/k6.js`.

The API allows `RATE_LIMIT_MAX` requests per IP per 15 minutes, so test a local production build with the limit raised rather than the public site (which would just return 429):

```
NODE_ENV=production DEMO_SITE=true SEED_DEMO=true JWT_SECRET=<random 32+ chars> DATABASE_URL=<a test database, never production> API_PORT=8899 APP_ORIGIN=http://localhost:8899 RATE_LIMIT_MAX=1000000 npm start
npm run loadtest -- http://localhost:8899
```

## Error tracking (Sentry)

1. Create a free account at sentry.io, then a project (platform: Node.js). Copy its **DSN** from Settings > Client Keys.
2. Set `SENTRY_DSN` in Render (waab-demo > Environment) or `.env`. One DSN covers the server and the browser.
3. Every 500 on the server and every crash in the page is sent with the route, request id and user id (the request id matches the server log line). No cookies, headers, request bodies, emails or names are sent.
4. In Sentry, add an alert rule (Alerts > Create > Issues) to email you on new issues.

Without `SENTRY_DSN` nothing is loaded or sent; the error-spike webhook (`ALERT_WEBHOOK_URL`) still works.

## Browser tests and security scan

- `npm run e2e` builds the app and runs Playwright in Chromium, Firefox, WebKit (Safari's engine), and Pixel and iPhone sizes: sign up, book, owner approves, sign, pay, review; language switching; sign-in protection; axe accessibility checks (WCAG 2.1 AA) on 15 screens in both languages; keyboard-only sign-in. First time: `npx playwright install chromium firefox webkit`.
- A failed run leaves a trace: `npx playwright show-report`.
- CI runs both on every push, plus an OWASP ZAP baseline scan of the running app. The ZAP report is attached to each CI run as `zap-report`. Rules that block the build are in `.zap/rules.tsv`.

## Health and monitoring

- **Liveness:** `GET /api/health` (the Docker HEALTHCHECK uses it).
- **Metrics:** Prometheus scrapes `GET /api/metrics` with `Authorization: Bearer $METRICS_TOKEN`. Suggested alerts:
  - `rate(waab_http_requests_total{status=~"5.."}[5m]) > 0.05`
  - p95 of `waab_http_request_duration_seconds` > 1s for 10 min
  - `waab_jobs_failed_total` increasing
- **Built-in alert:** more than `ALERT_5XX_THRESHOLD` server errors within `ALERT_WINDOW_MIN` minutes posts to `ALERT_WEBHOOK_URL` (Slack-compatible), at most once per window.
- **Logs:** JSON lines on stdout. Every line for a request carries `req.id`, which is also the `x-request-id` response header the user can quote. Ship stdout to your log platform (Datadog, Loki, CloudWatch).

## Responding to an error-spike alert

1. Search the logs for `level >= 50` (error) in the alert window; group by `msg`.
2. Take one `req.id` and pull all its lines to see the full request.
3. If a new release caused it, roll back to the previous image.
4. If one feature is failing (for example payments), turn it off without a deploy: remove it from `FLAGS` and restart.

## Backups and restore

The database is Neon Postgres, which keeps a change history for every branch (point-in-time restore). Check the history (restore) window in the Neon project's settings; it depends on the plan and is the furthest back you can restore.

- **Restore to a moment in time** (also practise it monthly):
  1. Neon console > the branch > **Restore** > pick a timestamp just before the problem.
  2. Neon keeps the pre-restore state as a backup branch, so a restore can itself be undone.
  3. Open connections drop for a moment and the app reconnects by itself (the connection string stays the same). Restart the service anyway to clear its in-memory cache, then check `/api/health`, then sign in as an admin and spot-check recent bookings.
- **Look before restoring:** create a child branch from a past timestamp and open it in the Neon SQL editor; nothing touches the live data.
- **Off-site copy (optional):** `pg_dump "$DATABASE_URL" -Fc -f waab-<date>.dump` with the direct (non-pooled) connection string, stored somewhere private. Restore one with `pg_restore --clean --no-owner -d "$DATABASE_URL" waab-<date>.dump`.
- **Reset the public demo to fresh demo data:** empty the tables (Neon SQL editor: `TRUNCATE users, spaces, bookings, payments, complaints, notices, advisors, articles, questions, reviews, meta;`) and restart the service; with `SEED_DEMO=true` it seeds again.

## Rotate the session secret

Change `JWT_SECRET` and restart. All users are signed out and simply sign in again.

## Suspend an abusive account

Admin panel → Users → Suspend. It takes effect on the user's next request (sessions are checked against the database every time).

## Local development

```
cp .env.example .env     # first time; fill JWT_SECRET for anything shared
npm install
npm run dev              # web on :5180, API on :8787 (demo data seeded)
npm test                 # API tests
```
Reset demo data: stop the server, delete `data/waab.db*`, start it again.
