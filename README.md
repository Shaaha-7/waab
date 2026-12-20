<div align="center">

# Wa'ab · وَعْب

### Every space is a chance to farm.

A bilingual marketplace that turns unused farm land in the UAE into rentable growing plots.<br>
Land owners list their space, growers book a plot, and both sign a digital contract and pay in one place.

[![CI](https://github.com/Shaaha-7/waab/actions/workflows/ci.yml/badge.svg)](https://github.com/Shaaha-7/waab/actions/workflows/ci.yml)
&nbsp;Arabic (RTL) + English&nbsp;·&nbsp;Web, desktop and mobile&nbsp;·&nbsp;WCAG-checked

**[Open the live demo →](https://waab-demo.onrender.com)**

</div>

---

## The problem, and what Wa'ab does about it

Across the Emirates there is farm land that sits unused, and many people who would like to grow their own food have nowhere to do it. Today they find each other through word of mouth, informal agreements and cash, with no contract and no way to check the land or the person.

**Wa'ab is the trusted middle:**

- Every listing is **verified by the Wa'ab team** before anyone can book it.
- The land is shown as an **aerial plot map**, so a grower picks the exact plots they want.
- Every rental comes with a **digital contract that the grower signs** in the app, on any device.
- **Payment is taken online** (card and Apple Pay through Stripe), and Wa'ab keeps a 10% commission.
- Growers get a **crop tracker, guidance articles and direct questions to farming specialists**.

## Who it is for

| | Growers (مستأجر) | Land owners (صاحب مزرعة) | Wa'ab team (admin) |
|---|---|---|---|
| **Find and list** | Search by emirate, price, plot size and facilities, as a list or on a UAE map | List land in a 5-step wizard: bilingual details, map pin, photos, plot layout with a live preview, price and facilities | Verification queue: approve and publish, or send back with a note |
| **Book and contract** | Choose plots and a rental period, request, sign the contract, pay | Approve or decline requests and see every contract | All bookings, contracts, payments and refunds in one view |
| **Run the rental** | Crop tracker with growth stages and a field journal, report an issue | Income chart (net of commission) and CSV export | Users (verify, suspend), complaints, announcements, specialists, articles, statistics |
| **Trust** | Rate the farm after the rental | Rate the grower | Moderate reviews |

## How a rental works

```mermaid
flowchart LR
  A[Owner lists land] --> B[Wa'ab verifies the listing]
  B --> C[Grower requests plots]
  C --> D[Owner approves]
  D --> E[Grower signs the contract]
  E --> F[Grower pays online]
  F --> G[Plot is active: crop tracker and guidance]
  G --> H[Rental ends: both sides leave a review]
```

Automatic reminders keep every booking moving: owners are reminded to respond, growers to sign and pay, and both are told when a rental is about to end. Requests that are never confirmed release their plots on their own.

## Try it

Open **[waab-demo.onrender.com](https://waab-demo.onrender.com)** and, on the sign-in page, choose **Try a demo account** as a grower, an owner or the Wa'ab team. The demo password is `waab-demo-2026`.

> This is a public demo with sample data, and its checkout uses Stripe's test mode, so no real money moves. The free server sleeps when nobody is using it, so the first visit can take about a minute to wake it.

## Built for production

Wa'ab is built to the standard of a live product, not a prototype. Every item below is checked automatically on every change.

| Area | What is in place |
|---|---|
| **Security** | Passwords hashed with bcrypt; sessions in secure, HTTP-only cookies; role and ownership checks on every action on the server; strict browser security headers (CSP, HSTS, frame blocking); rate limits on sign-in and on the whole API; every input validated |
| **Payments** | A booking becomes active only after Stripe itself confirms the payment, and the amount, currency and booking must match. Refunds go back through Stripe |
| **Data** | Managed PostgreSQL (Neon) with point-in-time restore, so data survives every deploy and can be rolled back to any moment within the retention window. Two growers can never book the same plot |
| **Quality** | 42 API tests (sign-in, permissions, the full booking flow, payments, reviews, reminders, concurrency); browser tests in Chrome, Firefox, Safari and on phones; automated accessibility checks on every main screen; an OWASP ZAP security scan; a dependency vulnerability audit |
| **Operations** | Health checks, structured logs with request IDs, Prometheus metrics, error-spike alerts, Sentry error tracking, and feature flags to switch payments, sign-up or guidance off without a deploy |
| **Process** | Every change goes through a pull request on a protected `main` branch and must pass CI before it can be merged. Secret scanning blocks credentials from being pushed |

The full results are in the [production checklist](docs/PRODUCTION-CHECKLIST.md).

## Technology

| Layer | Choice |
|---|---|
| Web app | React 18 + TypeScript, built with Vite. One codebase, Arabic right-to-left and English left-to-right |
| API | Node.js 24 + Express, with zod validation on every request |
| Database | PostgreSQL on Neon (embedded PGlite for development and tests) |
| Payments | Stripe Checkout (card and Apple Pay, in AED) |
| Hosting | Docker image, deployed to Render (Frankfurt) from `main` |
| Quality | Vitest + Supertest, Playwright, axe-core, OWASP ZAP, GitHub Actions |

```mermaid
flowchart LR
  U[Browser<br>Arabic / English] -->|HTTPS| API[Express API<br>auth · roles · validation]
  API --> DB[(PostgreSQL<br>Neon)]
  API --> S[Stripe<br>Checkout + webhooks]
  API --> M[Logs · metrics · Sentry]
```

More detail: [Architecture and security model](docs/ARCHITECTURE.md) · [API reference](docs/API.md) · [Operations runbook](docs/RUNBOOK.md)

## Roadmap

| Done | Next, before real customers |
|---|---|
| Grower, owner and admin web app, fully bilingual | UAE Pass sign-in and a certified e-signature for contracts |
| Production backend, security hardening, monitoring | Email and SMS notifications |
| Stripe payments and refunds (test mode verified) | Payouts to land owners (Stripe Connect) |
| Ratings, reviews and automatic reminders | A paid hosting plan that never sleeps |
| Browser, accessibility and security testing in CI | |
| Permanent PostgreSQL database with point-in-time restore | |

## For developers

Requires Node 24 or later. No database to install: development uses an embedded Postgres.

```powershell
git clone https://github.com/Shaaha-7/waab.git
cd waab
copy .env.example .env
npm install
npm run dev
```

The web app opens on http://localhost:5180 and the API runs on http://localhost:8787, both with demo data.

| Command | What it does |
|---|---|
| `npm run dev` | Web app and API with auto-reload |
| `npm test` | API test suite |
| `npm run e2e` | Browser tests (Playwright) |
| `npm run typecheck` | Type-check the web app and the server |
| `npm run build` | Type-check and build the web app for production |
| `npm start` | Run the API (it also serves the built app when `NODE_ENV=production`) |

<details>
<summary>Project layout</summary>

```
src/                    web app
  i18n.tsx              Arabic + English text, RTL/LTR, number, money and date formats
  store.tsx             data layer (all reads and writes go through `actions`)
  types.ts              domain model
  components/           plot map, UAE map, contract document, app shell, UI kit
  pages/grower|owner|admin/
server/
  src/app.ts            middleware: request id, logs, metrics, security headers, rate limits, CSRF, auth
  src/routes/           auth, grower/owner and admin endpoints; every write validated and role-checked
  src/db.ts             PostgreSQL storage, migrations, indexes, transactions
  src/context.ts        what each user is allowed to see
  src/payments.ts       Stripe checkout, webhook and refunds
  src/reminders.ts      booking reminders and rental lifecycle
  test/api.test.ts      API tests
e2e/                    browser and accessibility tests
docs/                   architecture, API, runbook, production checklist
```

</details>

Contributions go through pull requests to `main`; CI must pass before merging. Never commit `.env` files or keys: the repository is public.

---

<div align="center">
Made in the UAE · © 2026 Wa'ab
</div>
