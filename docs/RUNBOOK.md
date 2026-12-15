# Runbook

## Deploy

1. CI must be green (type-check, tests, build, audit).
2. Build the image: `docker build -t waab:<version> .`
3. Run with a persistent volume and secrets from your secret manager:
   ```
   docker run -d --name waab -p 8787:8787 -v waab-data:/data \
     -e JWT_SECRET=... -e APP_ORIGIN=https://app.waab.ae -e TRUST_PROXY=true \
     -e METRICS_TOKEN=... -e ALERT_WEBHOOK_URL=... waab:<version>
   ```
4. Check `GET /api/health` returns `{"status":"ok"}`.
5. Roll back = run the previous image tag on the same volume.

Put the app behind HTTPS (load balancer or reverse proxy) and set `TRUST_PROXY=true` so rate limits see real client IPs. Run a single instance while on SQLite.

## Free public demo (Render)

`render.yaml` describes a free demo service (`waab-demo`, Frankfurt) built from the Dockerfile on every push to `main`.

1. Sign in at render.com with GitHub and allow access to the `waab` repository.
2. **New > Blueprint**, pick the `waab` repo, and apply. Render creates the random `JWT_SECRET` itself.
3. After the first build (a few minutes), open the `https://waab-demo….onrender.com` address it shows.

Demo limits: no persistent disk (data resets on every restart or deploy), the service sleeps after ~15 minutes idle (the next visit takes about a minute), and the demo accounts are public. `DEMO_SITE=true` is what lets demo data run in production mode; never set it for real users.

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
NODE_ENV=production DEMO_SITE=true SEED_DEMO=true JWT_SECRET=<random 32+ chars> DB_PATH=/tmp/lt.db API_PORT=8899 APP_ORIGIN=http://localhost:8899 RATE_LIMIT_MAX=1000000 npm start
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

- Automatic: every `BACKUP_INTERVAL_HOURS` into `BACKUP_DIR`, keeping the last `BACKUP_KEEP`. **Copy `BACKUP_DIR` off the machine** (S3 or similar) on a schedule.
- Manual: `npm run backup`
- Restore (also practise it monthly on a staging copy):
  1. Stop the server.
  2. `npm run restore -- backups/waab-<timestamp>.db` (checks integrity first and keeps the old file as `*.before-restore`).
  3. Start the server and check `/api/health`, then sign in as an admin and spot-check recent bookings.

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
