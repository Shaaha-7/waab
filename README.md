# Wa'ab | وَعْب

**Every space is a chance to farm.** A marketplace that connects owners of unused farm space in the UAE with people who want to grow, with verified listings, an organised digital contract, payment and specialist guidance.

Arabic-first (RTL) with full English (LTR) switching on every screen.

## Status

| Part | State |
|---|---|
| Part 1: complete web app (grower, owner, admin), bilingual | ✅ Done (12 Dec 2026) |
| Part 2: production backend (security, RBAC, logging, metrics, backups, tests, CI) | ✅ Done (12 Dec 2026). See [docs/PART-2-BACKEND-PLAN.md](docs/PART-2-BACKEND-PLAN.md) |
| Before real launch | Payment provider, UAE Pass / e-signature, email/SMS provider, hosting (see the end of the Part 2 plan) |

## Run it

Requires Node 24+.

```powershell
cd waab
copy .env.example .env
npm install
npm run dev
```

This starts the web app on http://localhost:5180 and the API on http://localhost:8787 with demo data. On the sign-in page use **Try a demo account** (demo password `waab-demo-2026`; demo accounts never exist in production).

| Command | What it does |
|---|---|
| `npm run dev` | web + API with auto-reload |
| `npm test` | API test suite (security, RBAC, booking flow, backups...) |
| `npm run typecheck` | type-check web and server |
| `npm run build` | type-check + production web build |
| `npm start` | run the API (serves the built app when `NODE_ENV=production`) |
| `npm run backup` / `npm run restore -- <file>` | database backup / restore |

Docs: [Architecture & security model](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Runbook](docs/RUNBOOK.md)

## What's in it

**Growers (مستأجر):** sign up, search and filter land (emirate, price, plot size, facilities), list or map view, aerial plot map to pick exact plots, rental period, booking request, sign the contract with a drawn signature, demo checkout, crop tracker (growth ring, stages, field journal), report an issue, guidance articles, ask a specialist.

**Owners (صاحب مزرعة):** 5-step listing wizard (bilingual details, map pin, photos, divide land into plots with live preview, price, facilities), approve/reject requests, income chart and contracts (net of the 10% commission), CSV export.

**Wa'ab team (admin):** verification queue (approve & publish / send back with a note), users (verify, suspend), all bookings and contracts, payments and refunds, complaints, notifications to everyone / a role / one user, specialists and articles, Q&A answers, statistics and CSV reports.

## Project layout

```
src/
  i18n.tsx            Arabic + English text, RTL/LTR, number/money/date formats
  store.tsx           data layer (all reads/writes go through `actions`)
  types.ts            domain model
  components/
    Field.tsx         aerial field renderer: cover image + interactive plot map
    UaeMap.tsx        UAE map with listing pins / pin picker
    ContractDoc.tsx   rental contract document
    Shell.tsx         app layout per role (side rail, mobile tab bar, inbox)
    ui.tsx            buttons, modal, toasts, charts, growth ring, signature pad
  pages/grower|owner|admin/
server/
  src/app.ts          middleware chain: request id, logs, metrics, helmet, rate limit, CSRF, auth
  src/routes/         auth, app (grower/owner), admin; every write validated + role-checked
  src/db.ts           SQLite storage, migrations, indexes, transactions
  src/context.ts      role-scoped data (what each user may see)
  src/jobs.ts         background jobs with retry + backoff
  src/backup.ts       scheduled backups;  scripts/ backup + restore
  test/api.test.ts    API tests
```
