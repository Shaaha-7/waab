# API reference

Base path `/api`. JSON in, JSON out. Writes from browsers must come from `APP_ORIGIN`.
Errors: `{ "error": { "code", "message", "fields?" }, "requestId" }` with codes `validation` (400), `auth` (401), `forbidden` (403), `not_found` (404), `conflict` (409), `payload_too_large` (413), `rate_limited` (429), `disabled` (503, feature flag off), `generic` (500).
Every response carries `x-request-id`; include it when reporting a problem.

## System

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | /health | public | `{ status, db, uptime }`; 503 if the database is down |
| GET | /metrics | `Authorization: Bearer METRICS_TOKEN` | Prometheus text format |
| GET | /flags | public | enabled feature flags |
| POST | /webhooks/stripe | Stripe only (signature checked with `STRIPE_WEBHOOK_SECRET`) | handles `checkout.session.completed` / `async_payment_succeeded`; re-reads the session from Stripe before activating |

## Auth

| Method | Path | Body |
|---|---|---|
| POST | /auth/register | `name, email, phone, password (8–128), role: grower \| owner` |
| POST | /auth/login | `email, password` |
| POST | /auth/logout | — |
| GET | /auth/me | — (signed in) |

## App

| Method | Path | Role | Body / rules |
|---|---|---|---|
| GET | /bootstrap | any | data scoped to the caller (public data when signed out) + `me` + `flags` |
| POST | /bookings | grower | `spaceId, plotIds[1–20], months 1–12, start (YYYY-MM-DD, today…+1y)`; 409 if a plot is taken |
| POST | /bookings/:id/cancel | grower (own) | only while requested/approved |
| POST | /bookings/:id/sign | grower (own) | `signature`: PNG data URL ≤ 200 KB; only when approved |
| POST | /bookings/:id/pay | grower (own) | Only when signed; flag `payments`. **Stripe:** returns `{ checkoutUrl }` (Stripe Checkout); the booking stays `signed` until Stripe confirms. **Demo:** `method: card \| applepay \| bank`, activates at once |
| POST | /bookings/:id/pay/confirm | grower (own) | `sessionId` (`cs_…`): the server asks Stripe whether it was paid; returns `{ status: active \| pending }`. Idempotent |
| POST | /bookings/:id/review | grower or owner (party to it) | `stars 1–5, comment ≤ 600`; once per booking each, after the rental has started |
| PATCH | /bookings/:id/crop | grower (own) | `crop ≤ 80`; active only |
| POST | /bookings/:id/logs | grower (own) | `stage, note ≤ 500`; active only |
| POST | /bookings/:id/decision | owner (own) | `approve: boolean`; requested only |
| POST | /spaces | owner | `name{ar,en}, description{ar,en}, emirate, city{ar,en}, lat, lng (UAE bounds), totalArea, cols 1–8, rows 1–5, price, off[], facilities[], photos[≤6, ≤400 KB]` → goes to review |
| PUT | /spaces/:id | owner (own) | same body; rented/reserved plots can't be removed; goes back to review |
| POST | /complaints | signed in | `subject, body, bookingId?` (must be a party to the booking) |
| POST | /questions | grower | `advisorId, text`; flag `guidance` |
| POST | /notices/read | signed in | marks the caller's notices read |

## Admin (role `admin` only)

| Method | Path | Body |
|---|---|---|
| POST | /admin/spaces/:id/review | `approve, note` (note required to send back) |
| PATCH | /admin/users/:id | `verified?, suspended?` (admins can't be suspended) |
| POST | /admin/payments/:id/refund | — Stripe payments are refunded to the card first; then the booking is cancelled and plots freed |
| PATCH | /admin/reviews/:id | `hidden: boolean` (moderation; rating recalculated) |
| POST | /admin/complaints/:id/resolve | — |
| POST | /admin/notices | `to: all \| grower \| owner \| <userId>, title, body` |
| POST | /admin/advisors · PATCH /admin/advisors/:id/toggle | `name{ar,en}, specialty{ar,en}, years` |
| POST | /admin/articles · DELETE /admin/articles/:id | `title{ar,en}, body{ar,en}, tag, minutes` |
| POST | /admin/questions/:id/answer | `answer` |
