# Architecture

```
Browser (React SPA, Arabic RTL / English LTR)
   │  same-origin fetch, httpOnly session cookie
   ▼
Express API (server/src)
   request id → structured log → metrics → helmet/CSP → rate limit
   → JSON body (4 MB cap) → cookies → same-origin check → load user
   → route: zod validation → role check → ownership check → business rule
   → Postgres transaction → notification / background job
   ▼
PostgreSQL on Neon (pg pool)   point-in-time restore (Neon history)
```

## Key decisions

| Decision | Why | Revisit when |
|---|---|---|
| **PostgreSQL (Neon)** with JSONB documents plus indexed columns | Data survives deploys; managed backups with point-in-time restore; several API instances can share it. Every write transaction takes one advisory lock, so writes are serialised as they were on SQLite (no double bookings). Dev and tests run the same SQL on PGlite (embedded Postgres) with no setup | Heavy reporting → real columns instead of JSONB fields; high write volume → row locks instead of the global write lock. Only `server/src/db.ts` changes |
| **Session JWT in an httpOnly SameSite=Lax cookie** | Not readable by JavaScript (XSS can't steal it); no token handling in the client | Mobile apps need bearer tokens: add a token endpoint |
| **User reloaded from the database on every request** | Suspensions and role changes take effect immediately | Very high traffic: cache users briefly |
| **Server rebuilds plots from the layout** | The client can't invent plot IDs, prices or statuses | n/a |
| **One `/api/bootstrap` read, scoped by role** | The UI was built around one data snapshot; scoping happens in one audited function (`context.ts → bootstrap`) | Data grows large: paginate per page |
| **In-process job queue** | Retries/backoff without Redis for a single instance | Multiple instances → BullMQ + Redis behind the same `enqueue()` |
| **Feature flags from env** | Toggle payments/sign-up/guidance with a restart, no deploy | Need per-user rollout → a flag service |

## Security model

- **Authentication:** bcrypt (cost 12) password hashes; the same error for an unknown email and a wrong password, and a dummy compare so timing doesn't reveal which emails exist.
- **Authorization:** `requireRole` on every write; ownership checks (`ownBooking`, space owner); admin routes mounted behind `requireRole('admin')`. Hiding buttons in the UI is never relied on.
- **Data exposure:** visitors and growers never receive other users' emails or phones; password hashes never leave `db.ts` except to bcrypt.
- **Input:** zod on every body and id param; strings trimmed, control characters stripped, lengths capped; images must be base64 jpeg/png/webp under a size cap; unknown fields dropped; SQL only through bound parameters.
- **Browser:** CSP (`script-src 'self'`), `frame-ancestors 'none'`, nosniff, no `x-powered-by`; CSRF blocked by SameSite cookies plus an Origin check.
- **Abuse:** a global rate limit and a strict one on login/register; 4 MB body cap; request timeouts.
- **Config:** secrets only from the environment; startup fails in production with the default JWT secret or with demo seeding on.
- **Errors:** the client gets `{ error: { code, message }, requestId }`; stack traces only in the logs.

## Booking state machine

```
requested ──owner approves──▶ approved ──grower signs──▶ signed ──pays──▶ active ──▶ completed
    │ owner rejects / grower cancels      │ grower cancels                    │ admin refund
    ▼                                     ▼                                   ▼
 rejected / cancelled  (plots released)                                   cancelled
```
Plot status follows it: `available → reserved (request) → rented (paid)`. Reservation happens inside a transaction, so two growers can't take the same plot (the second gets HTTP 409).
