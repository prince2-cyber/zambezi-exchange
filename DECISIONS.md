# DECISIONS — Zambezi Exchange MVP

Format: one decision per entry, with the reason and what it rules out.
Anything still assumed rather than confirmed is marked **ASSUMPTION**.

## D-001 — Commission runs supplier → seller (confirmed 2026-12-08)
The seller books at the supplier's published price. The supplier owes the seller
`gross × commission_pct`, where `gross = published price × pax`. The supplier
keeps `gross − commission`.
Rules out: reverse (net-rate) settlement, per-drop settlement modes, seller
mark-up tracking. `capacity_drop.net_price_usd` is informational pricing for the
seller only and never changes the ledger.

## D-002 — No funds are held or moved
Zimbabwe's Reserve Bank payment licensing regime is the stated constraint.
`commission_entry.status` is a record of what the two parties agree happened.
The app never touches, escrows or refunds money.
Rules out: payments, payouts, deposits, refunds, subscription billing.

## D-003 — Postgres via Supabase, RLS as the isolation boundary
Tenant isolation lives in policies, not in query filters. `app_user` maps 1:1 to
`auth.users`; `app.current_org_id()` / `app.current_role()` derive the tenant from
`request.jwt.claims` so the same code path works in PostgREST and in tests.
Rules out: application-level tenant filters as the only guard, service-role
queries on user-facing paths.

## D-004 — Trusted state changes live in SECURITY DEFINER functions
`booking_request`, `booking`, `commission_entry` and `audit_log` have **no**
INSERT/UPDATE/DELETE grant and no write policy for `authenticated`. Confirming,
declining, withdrawing, verifying and changing commission status are functions.
Rules out: "the API route checks permission first" as the only safety net.

## D-005 — One conditional UPDATE is the overbooking gate
`accept_booking_request` does `update capacity_drop set seats_available = seats_available - pax
where id = … and seats_available >= pax`. Under READ COMMITTED the concurrent
writer blocks, re-checks the predicate and gets 0 rows, so the whole transaction
raises `insufficient seats`. `booking.request_id` UNIQUE and
`commission_entry.booking_id UNIQUE` are the second safety net.
Rules out: read-then-write seat checks, advisory locks, serializable retries.

## D-006 — Pending requests do not reserve seats
A seller can be declined because another seller got the last seat first. Nothing
is double-booked and no seat is held for a request that never converts.
**ASSUMPTION** — the alternative (seat hold with expiry) is real extra scope and
was not approved.

## D-007 — Confirmation is the only "confirmed"
No booking row exists until the supplier accepts. `booking_request.status` is
`pending | accepted | declined | withdrawn`; "accepted" and the existence of a
`booking` row are created in the same transaction.
Rules out: optimistic confirmation, auto-accept, seller-side status changes.

## D-008 — Append-only audit, written by triggers
Every row change on organisation/product/drop/request/booking/commission writes
`audit_log` from a trigger, plus semantic events (`booking.confirmed`,
`commission.paid`) from the functions. `audit_log` rejects UPDATE and DELETE with
a trigger, and no role is granted delete on business tables.
Rules out: hard deletes, "archive to clean up" tasks, mutable history.

## D-009 — Money and percentages are snapshotted at confirmation
`booking` stores `unit_price_usd`; `commission_entry` stores `commission_pct` and
the computed amounts, with `gross = commission + net` enforced by constraint.
Editing a product or a drop later cannot rewrite a past statement.
Rules out: deriving historical commissions from current product settings.

## D-010 — USD only, no currency column
Single currency, enforced by column naming (`*_usd`). No FX, no rounding policy
beyond `round(x, 2)` in the database.
Rules out: multi-currency, per-org currency, exchange-rate tables.

## D-011 — One user, one organisation
`app_user.org_id` is not nullable and there is no membership table. Onboarding is
`signup_create_org()`, which creates the pending org and links the caller in one
transaction, so nobody can attach themselves to an existing org.
Rules out: multi-org users, user-initiated invites (deferred until there is a
real need), org switching.

## D-012 — Verification is admin-only and manual
`admin_verify_organisation()` is the only path from `pending` to `verified`; an
owner editing their own org cannot change status (function check + column grant +
guard trigger). Unverified suppliers' drops are invisible to sellers.
Rules out: self-verification, email-domain verification, automatic approval.

## D-013 — Drop expiry is lazy
No cron. Browse queries filter `status = 'open' and expires_at > now()`; the
accept function re-checks both. Stale rows simply stop appearing.
Rules out: a scheduled job dependency in the MVP.

## D-014 — Single currency, single country, minimal personal data
Guest data is `guest_name` + `guest_contact` only, visible to the two parties.
No ID numbers, no guest marketing, no analytics on guest data. A privacy notice
page ships with the app.
**ASSUMPTION** — data controller registration under the Cyber and Data
Protection Act is the operator's legal action, not a code change.

## D-015 — Phone login deferred, email now
Supabase phone OTP needs an SMS provider with per-message cost and credentials.
Phase 1: email + password (or magic link). `phone` is kept on the profile and on
organisations for WhatsApp contact.
**ASSUMPTION** — flagged as a cost decision, not a technical limit.

## D-016 — Cancellations are out of scope for the MVP
`booking.status` has `cancelled` but no cancel/restock/refund flow, and no
commission reversal, is built.
**ASSUMPTION** — revisit only when a real operator asks.

## D-018 — Email + password now, signup intent carried in auth metadata (Step 2)
Supabase Auth email/password. Signup business details live in
`user.raw_user_meta_data` until a session exists; `signup_create_org()` then
creates the pending organisation and `app_user` row in one transaction. The
metadata path also finishes onboarding if the account was created earlier and the
first sign-in happens later.
Rules out: a server-held "pending signup" table, org creation from the client.

## D-019 — The service role key stays on the server
`SUPABASE_SERVICE_ROLE_KEY` is used by `scripts/seed-users.mjs` to create the FAKE
demo accounts, and by the account-setup server actions: signup, sign-in (confirm a
missing email, D-026) and `/setup`. It is read in `lib/supabase/admin.ts`, which
is only imported by server code, and never reaches the browser. Every user-facing read and
write still runs on the anon key with RLS in force.
Rules out: service-role queries on user pages, cookie-based superuser sessions,
sending the key to the client.

## D-026 — No email confirmation before an account works
A new account must be usable at once. `signUpAction` creates the user through the
Admin API with `email_confirm: true`, then signs in with the password the person
just chose, and finishes organisation onboarding in the same request. Signup
falls back to `auth.signUp` when no service key is set, which needs email
confirmation off in the Supabase project.
Mail can still be missing or a step can fail, so the account repairs itself:
sign-in confirms an unconfirmed email and retries once; retrying signup on an
existing email signs in with the password just typed first, and only then
confirms the email, keeps the newer business details and continues; and `/setup`
lets a signed-in account with no organisation add the details by hand. A wrong
password stops the retry with no change to the account: Supabase checks the
password before it reports an unconfirmed email, so a failed sign-in cannot
confirm an address or change details. Sign-in never fails only because the
organisation step failed.
Rules out: a "check your inbox" wall between signup and first use, magic-link-only
onboarding, support requests about missing confirmation mail. Verification of the
organisation, which gates trading, is still manual and separate (D-012).

## D-024 — Notifications are in-app, not email (Step 7)
There is no verified sending domain and no consent to email guests, so a request
and its outcome write a row in `notification` for the affected organisation. A
trigger writes them; users only read their own and mark them read through
`mark_notifications_read()`. The header shows the unread count.
Rules out: email or SMS in the MVP, notification preferences, digests, guest
contact details copied into a message body.

## D-025 — The statement is a read-only view plus a CSV export (Step 6)
`/statements` groups `commission_entry` rows by month for the signed-in
organisation and offers `/statements/export?period=YYYY-MM`. The export runs
under the same RLS as the page and quotes every cell, prefixing `=`, `+`, `-`
or `@` so a guest name cannot run as a spreadsheet formula.
Rules out: a separate reporting database, emailed statements, editing amounts.

## D-023 — Sellers see verified suppliers, and keep sight of drops they asked for (Step 4)
A seller needs the supplier's name next to a drop. Rather than a new API route,
a second permissive policy exposes `organisation` rows with `status = 'verified'`
to any verified organisation. A second policy keeps a drop visible to the seller
who has a request on it, after its seats run out or it closes, so `/requests`
stays readable.
Rules out: exposing pending or suspended organisations, a service-role browse
query, and losing a request's context when the drop fills up.

## D-020 — Verification is a screen, and the queue is the only admin feature
`/admin/verify` lists pending organisations first and verifies through
`admin_verify_organisation()`. The button is convenience; the function re-checks
the caller's role.
Rules out: bulk verification, auto-approval, verification by email domain.

## D-021 — Session-dependent pages are forced dynamic
`/`, `/dashboard`, `/pending`, `/admin/verify` set `export const dynamic =
'force-dynamic'`. Without it Next prerenders them at build time, so a build
without env vars would serve a cached landing page to a signed-in user.

## D-022 — Design deliverables are editable Figma files
Every design request (screen, flow, component, mockup, landing page) is delivered
as an editable Figma Design file in the project's single file, not as HTML, an
image, SVG or prose. Foundations (colour, type scale, spacing, radius variables)
come before screens; every fill, stroke, text style and spacing binds to a
variable. One page per area (Foundations, Components, Screens), mobile frames at
390 px, real Auto Layout, live text layers, components with default/pressed/
disabled/error variants, vector icons over raster, meaningful layer names. Each
frame is screenshotted and checked for overflow, clipping and overlap before it
is reported. Tokens: midnight navy primary, emerald accent/success, white
surface, silver borders/secondary text, amber warning, red error, Inter.
Status: partly delivered. The connected Figma integration can read files and
export node images, but cannot create pages, frames, text or components. So the
deliverable is a Figma development plugin (`figma/`) that the user runs once in the
file; it creates the pages, styles, screens and Auto Layout frames inside Figma.
Still open: styles bound to Figma variables, and components with default/pressed/
disabled/error variants. No HTML is delivered in place of a Figma file.

## D-017 — Seed data is structurally labelled FAKE
Every seeded row has `is_seed_demo = true` and a `FAKE —` name prefix. The UI
shows a DEMO DATA banner when demo rows are in view. No invented partner, price,
commission rate or regulation is presented as real.
