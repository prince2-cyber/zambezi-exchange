# Zambezi Exchange — Data Model Proposal (Step 1, awaiting approval)

Status: **APPROVED 2026-12-08** — implemented in `supabase/migrations/0001`–`0004`.
Commission direction confirmed: supplier owes seller (see [DECISIONS.md](DECISIONS.md) D-001).
Target: Postgres 15 (Supabase), Row-Level Security on every table, append-only audit.

---

## 1. Tenancy and roles

Two identity layers:

- `auth.users` — Supabase auth (email/password or magic link; phone OTP later, see A4).
- `app_user` — app profile, 1:1 with `auth.users`, carries the tenant and role.

**One user belongs to exactly one organisation in the MVP** (A6). Roles are per user, not per org, because an org is either a supplier, a seller, or the platform.

| Role | `app_user.role` | Belongs to |
|---|---|---|
| Supplier | `supplier` | org with `kind='supplier'` |
| Seller (hotel/agent) | `seller` | org with `kind='seller'` |
| Admin | `admin` | the single `platform` org |

Admin accounts are created by seed script only. No admin self-signup.

Enums:

```sql
org_kind         = ('supplier','seller','platform')
org_status       = ('pending','verified','suspended')
app_role         = ('supplier','seller','admin')
drop_status      = ('open','closed','expired','cancelled')
request_status   = ('pending','accepted','declined','withdrawn')
booking_status   = ('confirmed','cancelled')      -- cancels unused in MVP (A7)
commission_status= ('owed','paid','disputed')
```

---

## 2. Tables

### `organisation`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | `gen_random_uuid()` |
| `name` | text not null | |
| `kind` | `org_kind` not null | |
| `status` | `org_status` not null default `'pending'` | admin-verified only |
| `city` | text | default `'Victoria Falls'` |
| `contact_name`, `contact_email`, `contact_phone` | text | business contact, not guest data |
| `is_seed_demo` | boolean not null default false | **FAKE-data marker, see §7** |
| `verified_at` | timestamptz | |
| `verified_by` | uuid → `app_user.id` | |
| `created_at`, `updated_at` | timestamptz | |

Constraint: `kind='platform'` implies `status='verified'`.

### `app_user`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk → `auth.users.id` (on delete restrict) | |
| `org_id` | uuid not null → `organisation.id` | indexed |
| `role` | `app_role` not null | must match org `kind` (trigger) |
| `full_name` | text not null | |
| `email`, `phone` | text | `check (email is not null or phone is not null)` |
| `is_active` | boolean default true | |
| `is_seed_demo` | boolean default false | |
| `created_at` | timestamptz | |

### `product`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `supplier_org_id` | uuid not null → `organisation.id` | must be a `supplier` org (trigger) |
| `name` | text not null | e.g. "Sunset cruise" |
| `description` | text | |
| `price_usd` | numeric(12,2) not null | `check (price_usd > 0)` |
| `default_capacity` | int not null | `check (default_capacity >= 1)` |
| `default_commission_pct` | numeric(5,2) not null | `check between 0 and 100` |
| `is_active` | boolean default true | soft retire, never delete |
| `is_seed_demo` | boolean default false | |
| `created_by` | uuid → `app_user.id` | |
| `created_at`, `updated_at` | timestamptz | |

No `currency` column — USD only in MVP (A2).

### `capacity_drop`
A dated, perishable allotment. This is the core object of the product.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `product_id` | uuid not null → `product.id` | |
| `supplier_org_id` | uuid not null → `organisation.id` | denormalised for RLS + fast lists |
| `service_date` | date not null | |
| `service_time` | time not null | |
| `seats_total` | int not null | `check >= 1` |
| `seats_available` | int not null | `check (seats_available between 0 and seats_total)` |
| `net_price_usd` | numeric(12,2) null | optional per-seat net offered to seller; informational only (A1) |
| `commission_pct` | numeric(5,2) not null | **snapshot** of product default at creation; editable on the drop |
| `expires_at` | timestamptz not null | after this the drop stops appearing |
| `status` | `drop_status` not null default `'open'` | |
| `note` | text | "Boat leaves 16:30 sharp" |
| `is_seed_demo` | boolean default false | |
| `created_by` | uuid → `app_user.id` | |
| `created_at`, `updated_at` | timestamptz | |

Indexes: `(status, expires_at)`, `(supplier_org_id, service_date)`.
`seats_available` is only ever changed by the accept function (§4) — no client UPDATE path to it.
Expiry is **lazy**: browse filters `status='open' and expires_at > now()`. No cron job in MVP.

### `booking_request`
The seller's ask. Pending requests **do not hold seats** (A5) — this is the key tradeoff that makes the ledger honest and the race simple.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `drop_id` | uuid not null → `capacity_drop.id` | |
| `seller_org_id` | uuid not null → `organisation.id` | |
| `guest_name` | text not null | |
| `guest_contact` | text not null | one field: phone or email (minimal data, A3) |
| `pax` | int not null | `check (pax > 0)` |
| `seller_note` | text | |
| `status` | `request_status` not null default `'pending'` | |
| `decided_at`, `decided_by` | timestamptz, uuid | |
| `decline_reason` | text | |
| `is_seed_demo` | boolean default false | |
| `created_at`, `updated_at` | timestamptz | |

Indexes: `(drop_id, status)`, `(seller_org_id, created_at desc)`.

### `booking`
Created **only** inside `accept_booking_request()` — there is no other write path, so status can never be "confirmed" before the supplier confirms. Snapshot of the commercial terms is copied here so later product edits cannot rewrite history.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `request_id` | uuid not null **unique** → `booking_request.id` | 1:1 with request |
| `drop_id`, `product_id`, `supplier_org_id`, `seller_org_id` | uuid not null | |
| `guest_name`, `guest_contact` | text not null | copied from request |
| `pax` | int not null | |
| `unit_price_usd` | numeric(12,2) not null | snapshot of `product.price_usd` |
| `gross_amount_usd` | numeric(12,2) not null | `unit_price_usd * pax` (generated) |
| `service_date`, `service_time` | date, time | copied from drop |
| `status` | `booking_status` default `'confirmed'` | |
| `confirmed_at`, `confirmed_by` | timestamptz, uuid | |
| `is_seed_demo` | boolean default false | |
| `created_at` | timestamptz | |

### `commission_entry`
One row per confirmed booking, created in the same transaction.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `booking_id` | uuid not null **unique** → `booking.id` | prevents double-ledgering |
| `supplier_org_id`, `seller_org_id` | uuid not null | |
| `period_month` | date not null | 1st of the month of `service_date`; statement grouping key |
| `gross_amount_usd` | numeric(12,2) not null | from booking |
| `commission_pct` | numeric(5,2) not null | snapshot |
| `commission_amount_usd` | numeric(12,2) not null | `round(gross * pct/100, 2)` |
| `net_to_supplier_usd` | numeric(12,2) not null | `gross - commission_amount` |
| `status` | `commission_status` not null default `'owed'` | |
| `status_note` | text | dispute reason |
| `status_changed_by`, `status_changed_at` | uuid, timestamptz | |
| `paid_at` | timestamptz | |
| `is_seed_demo` | boolean default false | |
| `created_at` | timestamptz | |

`check (gross_amount_usd = commission_amount_usd + net_to_supplier_usd)`.
Amounts are immutable after insert. Status changes go through `set_commission_status()` and are audited. **Money never moves through the app** — statuses are records only.

### `audit_log` (append-only)
| Column | Type | Notes |
|---|---|---|
| `id` | bigserial pk | |
| `org_id` | uuid null | who the event concerns |
| `actor_user_id` | uuid null | `auth.uid()` at write time |
| `actor_role` | text | |
| `action` | text not null | `'booking.confirmed'`, `'commission.disputed'`, … |
| `entity_type`, `entity_id` | text not null, uuid not null | |
| `before`, `after` | jsonb | row snapshots (PII-light: guest contact kept) |
| `context` | jsonb | reason, request id, etc. |
| `created_at` | timestamptz default now() | |

Written by **table triggers**, not by app code, so a bug or a forgotten call cannot skip the log. No UPDATE/DELETE privileges granted to anyone; no RLS policy allows writes.

### `notification_log` (proposed, built in Step 7)
Add now so the schema is stable, or defer? Proposed columns: `id`, `org_id`, `channel` (`'whatsapp'|'email'`), `template`, `recipient`, `related_type`, `related_id`, `provider` (`'click_to_chat'|'smtp'|'whatsapp_cloud'`), `status` (`'generated'|'sent'|'failed'`), `payload jsonb`, `created_at`.
This is the record the notification interface writes through, and the reason WhatsApp Business API can be swapped in later without touching booking code.

---

## 3. Row-Level Security matrix

Helper functions (all `security definer`, `stable`, `set search_path = public`):

```sql
current_user_org_id()  -> uuid
current_user_role()    -> app_role
is_admin()             -> boolean
current_org_verified() -> boolean
current_org_kind()     -> org_kind
```

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `organisation` | own org; admin: all | authenticated user may create a `pending` `supplier`/`seller` org (signup) | own org contact fields only; `status`/`verified_*` blocked by trigger unless admin | none |
| `app_user` | self, own-org colleagues, admin: all | self on signup (must match `auth.uid()`, role from chosen org kind) | self (`full_name`, `phone`) | none |
| `product` | supplier: own org rows; seller: products that have a visible open drop; admin: all | supplier, verified org only | own org rows (not `supplier_org_id`) | none |
| `capacity_drop` | supplier: own org; seller: `status='open' and expires_at > now() and seats_available > 0` and supplier verified; admin: all | supplier, verified org, product of own org | own org rows, but `seats_available` not writable from client (column grant) | none |
| `booking_request` | seller: own org; supplier: requests on their drops; admin: all | **only** via `create_booking_request()` (no direct INSERT policy) | seller withdraw via function; supplier accept/decline via functions (no direct UPDATE policy) | none |
| `booking` | both parties; admin: all | none (function only) | none (function only) | none |
| `commission_entry` | both parties; admin: all | none (function only) | none — status via `set_commission_status()` | none |
| `audit_log` | own-org rows; admin: all | none (triggers) | none | none |
| `notification_log` | own org; admin: all | server-side via function | none | none |

`authenticated` gets no `DELETE` grant on any table, in code and in policy. Deletes are impossible for app users, by design — audit rule.

---

## 4. Atomic booking acceptance (no double-booking)

`accept_booking_request(p_request_id uuid) returns uuid` — `security definer`, single transaction:

```
1. select ... from booking_request where id = p_request_id for update
   -> must be status 'pending' and caller is the drop's supplier org
2. select drop for share; must be status 'open' and expires_at > now()
3. update capacity_drop
      set seats_available = seats_available - pax
    where id = drop_id
      and seats_available >= pax          -- the gate
   returning ...
   -> 0 rows  => raise INSUFFICIENT_SEATS  (whole transaction rolls back)
4. update booking_request set status='accepted', decided_at, decided_by
5. insert booking (snapshot price/pax/commission)
6. insert commission_entry (amounts computed server-side)
7. audit rows for request, drop, booking, commission
```

Under `READ COMMITTED`, the conditional `UPDATE … WHERE seats_available >= pax` takes a row lock and re-evaluates the predicate after any concurrent writer commits, so N concurrent accepts for the last seat produce one success and N−1 `INSUFFICIENT_SEATS`. `booking.request_id UNIQUE` and `commission_entry.booking_id UNIQUE` are the second safety net against any retry/double-submit.

Other functions (all `security definer`, all audited):

- `create_booking_request(drop_id, guest_name, guest_contact, pax, note)` — role `seller`, verified org, drop open/unexpired, `pax <= seats_available` at request time (advisory only).
- `decline_booking_request(request_id, reason)` — supplier of the drop.
- `withdraw_booking_request(request_id)` — seller, pending only.
- `set_commission_status(entry_id, status, note)` — either party; `owed → paid`, `owed → disputed`, `paid → disputed`, `disputed → paid`.

---

## 5. Statements and CSV

View `commission_statement` — `(org_id, period_month, counterparty_org_id, entries, gross_usd, commission_usd, owed_usd, paid_usd, disputed_usd)` filtered to the caller's org.
CSV export is a Next.js route handler over that view (`/statements/[month].csv`), UTF-8 with BOM so Excel on Windows opens it correctly, plus a WhatsApp-shareable summary line.

---

## 6. Testing hooks

- Concurrency: two-browser/2-connection test hammering `accept_booking_request` for the last seat; assertion = exactly one booking, `seats_available = 0`, one commission row.
- Permissions: matrix test impersonating each role via `set request.jwt.claims` against each table (read/write/delete), plus cross-org access attempts.
- Audit: every state transition leaves exactly one audit row; no path can delete one.

---

## 7. Seed data labelling

Every seeded org/product/drop/booking carries `is_seed_demo = true`, and names are prefixed `FAKE —` (e.g. `FAKE — Zambezi Sunset Cruises (DEMO)`). The UI shows a persistent "DEMO DATA" banner when the signed-in org or any visible row is `is_seed_demo`. Nothing invented is presented as a real partner, price or regulation.

---

## 8. Assumptions I need you to confirm (flagged, not decided)

- **A1 — Commission direction.** Proposed: the **supplier owes the seller** commission = `gross × commission_pct`, `gross = published price × pax`, `net_to_supplier = gross − commission`. An optional `net_price_usd` on a drop is informational pricing for the seller and does not change the ledger maths. This is the one assumption that changes every number in the product — see the question below.
- **A2 —** USD only, enforced by column naming and no currency field. No FX.
- **A3 —** Guest data limited to `guest_name` + `guest_contact`, stored for the booking only, shown only to the two parties, included in the privacy notice. No ID numbers, no marketing use.
- **A4 —** "Email or phone login": Supabase phone OTP needs an SMS provider with per-message cost and credentials. Proposal: ship email + password now, keep `phone` on the profile, and add phone OTP when you supply an SMS provider. Flagging because it costs money per login.
- **A5 —** Pending requests do not reserve seats. Two sellers can be declined for the same last seat; nothing is double-booked, but a seller can lose a sale they thought was safe. Alternative (hold seats on request, auto-release on expiry) is real extra scope — say if you want it.
- **A6 —** One user = one organisation. No switching between orgs, no multi-org membership.
- **A7 —** Cancellations: `booking_status` includes `cancelled` but no cancel/restock/refund flow is built in the MVP.
- **A8 —** No funds are held, moved, escrowed or refunded. Commission status is a record, not a payment.
- **A9 —** Data controller registration under the Cyber and Data Protection Act is your legal action, not a code task. I will add the privacy notice page and minimal-collection defaults.
