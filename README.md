# Zambezi Exchange

B2B tourism network for Victoria Falls. Small hotels, agents and activity
operators trade **perishable capacity** — the 12 unsold seats on tonight's
sunset cruise — with an auditable commission trail and a WhatsApp-first
workflow.

**Status: Step 8 of 8 complete for the MVP scope.** Schema and RLS, auth and
verification, supplier products and drops, seller browse and request, supplier
confirm and decline with atomic seats, the commission statement and CSV export,
in-app notifications, and the database tests. Settlement and payments stay
outside the app by design.

## What this does and does not do

- Records commissions. **Never holds or moves money.** Settlement happens outside
  the app (Reserve Bank licensing constraint).
- Isolates tenants in Postgres with Row-Level Security, not in application code.
- Prevents double-booking with a single conditional seat decrement inside one
  transaction.
- Keeps an append-only audit log; no business table can be deleted from the app.
- Does **not** process payments, do multi-currency, or run an itinerary engine.

## Setup

```bash
# 1. install dependencies
bun install          # or: npm install

# 2. environment
cp .env.example .env
# fill in, from the Supabase dashboard:
#   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
#   DATABASE_URL  (Project Settings → Database → Connection string, session mode, port 5432)

# 3. check .env and the database before touching either
bun run preflight

# 4. apply schema (0001 → 0006) and FAKE demo data
bun run db:migrate
bun run db:seed

# 4a. no DATABASE_URL? Paste instead of migrating.
#     Regenerate the bundle whenever a migration changes:
bun run sql:bundle
#     Dashboard → SQL Editor → New query → paste supabase/apply-in-sql-editor.sql → Run
#     (one transaction; re-running is safe; on conflict inserts do nothing)

# 4. create the FAKE demo accounts (prints one password for all of them)
#    needs SUPABASE_SERVICE_ROLE_KEY only — not DATABASE_URL
bun run seed:users

# 5. run it
bun run dev          # http://localhost:3000

# 6. prove the database (needs DATABASE_URL)
bun run db:test
```

If `NEXT_PUBLIC_SUPABASE_URL` or the anon key is missing, the app still starts and
shows a setup card naming the missing variables, instead of failing.

`bun run sql:check` applies all migrations and the seed to an in-process PGlite
Postgres — a fast syntax/reference check that needs no database, but does **not**
prove RLS or concurrency behaviour. `bun run sql:smoke` runs the real
request → accept → ledger flow and the last-seat refusal against the same
in-process Postgres. Neither replaces `db:test`, which needs `DATABASE_URL`.

`bun run sql:bundle` writes `supabase/apply-in-sql-editor.sql` — every migration
and the seed as one paste-able script for the Supabase SQL Editor,
wrapped in a single transaction and recording the same migration history the
runner uses. Use it when `DATABASE_URL` is unavailable or the pooler is
unreachable; re-run it after any migration change.

Destructive re-run, only on a throwaway database:

```bash
CONFIRM_RESET=yes bun run db:reset
```

## Preflight

`bun run preflight` checks, before any migration runs, that `.env` exists and holds
the four keys with plausible shapes, that the Supabase URL is an https project
URL, that `DATABASE_URL` has no placeholder password and is not on the
transaction pooler (port 6543 breaks the RLS tests), that the database actually
accepts the connection, that `auth.users` exists, and that RLS is enabled on every
`public` table. Each problem is one line, prefixed `x`; warnings are `!`.

Exit code 0 means it is safe to migrate. Exit code 1 lists what to fix. Secret
values are never printed — only key names, lengths and shapes. Point it at another
file with `node scripts/preflight.mjs --env path/to/.env`.

## Migrations

| File | Contents |
|---|---|
| `supabase/migrations/0001_schema.sql` | enums, 8 tables, integrity guards, tenant helpers |
| `supabase/migrations/0002_functions.sql` | onboarding, request, atomic accept, decline, withdraw, commission status |
| `supabase/migrations/0003_rls.sql` | RLS policies and column-level grants |
| `supabase/migrations/0004_audit_triggers.sql` | audit triggers on every business table |
| `supabase/migrations/0005_seller_marketplace.sql` | verified-organisation directory, drop visibility for a seller's own requests |
| `supabase/migrations/0006_decided_timestamp.sql` | fixes the decision-time check so withdraw works |
| `supabase/migrations/0007_booking_visibility.sql` | a booked product stays readable to both parties |
| `supabase/migrations/0008_notifications.sql` | notification table, request triggers, mark read |

`scripts/migrate.mjs` tracks applied files in `app.schema_migrations` and runs
each file as one transaction (a failure rolls the whole file back).

## Auth and verification (Step 2)

Email + password through Supabase Auth. Phone OTP is deferred until an SMS
provider is chosen (per-message cost); `phone` is captured at signup because
WhatsApp is the working channel.

| Route | Who | Purpose |
|---|---|---|
| `/` | anyone | landing; redirects signed-in users to the dashboard |
| `/signup` | anyone | creates the auth user **and** a pending organisation |
| `/login` | anyone | email + password |
| `/auth/callback` | Supabase | confirmation link; finishes organisation setup |
| `/setup` | signed in, no organisation | add the business details and finish the account |
| `/dashboard` | signed in | organisation, role and verification status |
| `/pending` | signed in, unverified | what happens next while waiting |
| `/admin/verify` | admin only | verify or review organisations |
| `/privacy` | anyone | what is collected and who can see it |
| `/products`, `/drops` | supplier | offers, and dated drops with seats |
| `/market` | seller | live drops from verified suppliers |
| `/market/[dropId]` | seller | request seats for a named guest |
| `/requests` | seller | own requests, withdraw a pending one |
| `/inbox` | supplier | pending requests to confirm or decline |
| `/bookings` | both | confirmed bookings and their commission |
| `/statements` | both | commission by month, mark paid or disputed |
| `/statements/export` | both | CSV of one month, same RLS, formula-safe |
| `/notifications` | both | new requests and outcomes, mark all read |

Signup details (business name, type, contact) are stored in the auth user's
metadata and turned into an organisation by `signup_create_org()` once a session
exists. The function is the only way to create an organisation, so a user can
never attach themselves to an existing one.

**No email confirmation is needed.** `signUpAction` creates the user through the
Supabase Admin API with `email_confirm: true`, signs in with the chosen password
and finishes onboarding in the same request, so a new account can trade as soon
as an administrator verifies the organisation. This needs
`SUPABASE_SERVICE_ROLE_KEY` in `.env`; it is read on the server only. Without the
key, signup falls back to `auth.signUp` and then needs email confirmation turned
off in the Supabase project.

Two recovery paths keep an account usable when mail is missing or a step fails:

- **Sign-in confirms the email.** If Supabase says the email is not confirmed,
the server confirms it with the Admin API and retries the sign-in once. A person
who never got the mail can still sign in with their password.
- **Retrying signup finishes the old account.** If the email already exists, the
server first signs in with the password just typed. Only a correct password lets
it confirm the email, keep the newer business details and go to `/pending`. A
wrong password changes nothing and shows "sign in instead".
- **`/setup` is never a dead end.** A signed-in account with no organisation is
sent to `/setup` to type the business details; `signInAction` and the dashboard
route there instead of failing.

Verification is manual by design: unverified suppliers' drops are invisible to
sellers, so a partner is always a real business before money is owed.

**Demo accounts** are created by `bun run seed:users` against the seeded FAKE
organisations: two suppliers, two sellers, one admin. They are fake and exist
only in the demo database. `seed:users` prints one password for all of them
(currently `ZambeziDemo!2026r9`).

`bun run db:test` runs against that same database, so it deletes its own
`TEST —` rows when it finishes. If an interrupted run leaves rows behind, run
`node scripts/cleanup-test-rows.mjs`.

**Demo banner.** Every seeded row carries `is_seed_demo`; when a signed-in
organisation is a demo record, a persistent `DEMO DATA` banner is rendered by the
root layout.

## Roles

| Role | Can do |
|---|---|
| **Supplier** | manage products, release capacity drops, confirm or decline requests in `/inbox`, mark commission paid or disputed |
| **Seller** | browse live drops (`/market`), request seats for a guest (`/requests`), withdraw a pending request, mark commission paid or disputed |
| **Admin** | see everything, verify or suspend organisations |

Verification is manual: a new organisation is `pending` until an admin verifies
it. Unverified suppliers' drops are invisible to sellers.

## The one race that matters

`accept_booking_request()` is the only path to a confirmed booking:

```sql
update capacity_drop
   set seats_available = seats_available - pax
 where id = drop_id
   and seats_available >= pax;   -- the gate
```

Two suppliers confirming the last seat at the same instant: one transaction wins,
the other updates zero rows and raises `insufficient seats`, rolling back its
booking, commission entry and audit rows. `booking.request_id` and
`commission_entry.booking_id` are UNIQUE as a second line of defence.

## Data model in one picture

```
organisation (supplier | seller | platform)
   └─ app_user (role: supplier | seller | admin)
   └─ product (price_usd, default_commission_pct)
        └─ capacity_drop (service date+time, seats_total → seats_available,
                          commission_pct snapshot, expires_at)
             └─ booking_request (guest, pax, pending → accepted | declined | withdrawn)
                  └─ booking (created only on accept, immutable commercial terms)
                       └─ commission_entry (gross, %, amount owed, owed | paid | disputed)
audit_log — append-only, written by triggers
```

## FAKE data

Everything in `supabase/seed.sql` is fake and marked two ways: `FAKE —` name
prefixes and `is_seed_demo = true` on every row. Two demo suppliers, two demo
sellers, one pending seller, three drops and one already-commissioned booking
exist to exercise the flow. No real partner, price, commission rate or regulation
is represented. User accounts are created in Step 2 through Supabase auth.

## Conventions

- USD, `numeric(12,2)`, no currency column.
- Tenant ids are never trusted from the client; they come from `app_user`.
- No `delete` anywhere in application code.
- Decisions and open assumptions: [DECISIONS.md](DECISIONS.md).
- Design file: [figma/README.md](figma/README.md) holds the Figma builder plugin
  and the steps to run it in the project file.
- Schema rationale and approved assumptions: [SCHEMA_PROPOSAL.md](SCHEMA_PROPOSAL.md).
- `npm run build` wipes `.next/`; restart the dev server afterwards
  (`node_modules/.bin/next dev --hostname 127.0.0.1 --port 3000`).
