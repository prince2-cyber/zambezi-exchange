-- Zambezi Exchange :: 0001 — enums, tables, integrity guards, tenant helpers.
-- Invariants enforced here, not in application code:
--   * no DELETE path for app users on any business table (audit rule)
--   * seats_available can only fall, and only by the accept transaction
--   * commission amounts are immutable once written
--   * audit_log rejects UPDATE/DELETE from anyone
begin;

-- Roles used by PostgREST/RLS. No-ops on Supabase, harmless on plain Postgres.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

create schema if not exists app;
grant usage on schema app to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------- enums
create type public.org_kind          as enum ('supplier', 'seller', 'platform');
create type public.org_status        as enum ('pending', 'verified', 'suspended');
create type public.app_role          as enum ('supplier', 'seller', 'admin');
create type public.drop_status       as enum ('open', 'closed', 'expired', 'cancelled');
create type public.request_status    as enum ('pending', 'accepted', 'declined', 'withdrawn');
create type public.booking_status    as enum ('confirmed', 'cancelled');
create type public.commission_status as enum ('owed', 'paid', 'disputed');

-- ---------------------------------------------------------------- helpers
create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- organisation
create table public.organisation (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) between 2 and 120),
  kind          public.org_kind not null,
  status        public.org_status not null default 'pending',
  city          text not null default 'Victoria Falls',
  contact_name  text,
  contact_email text,
  contact_phone text,
  is_seed_demo  boolean not null default false,
  verified_at   timestamptz,
  verified_by   uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint platform_org_verified check (kind <> 'platform' or status = 'verified'),
  constraint verified_has_timestamp check ((status = 'verified') = (verified_at is not null))
);

-- ---------------------------------------------------------------- app_user
create table public.app_user (
  id           uuid primary key,
  org_id       uuid not null references public.organisation(id) on delete restrict,
  role         public.app_role not null,
  full_name    text not null check (length(btrim(full_name)) between 1 and 120),
  email        text,
  phone        text,
  is_active    boolean not null default true,
  is_seed_demo boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint contact_required check (email is not null or phone is not null)
);

create index app_user_org_idx on public.app_user (org_id);

-- Supabase owns auth.users; link to it when present.
do $$
begin
  if to_regclass('auth.users') is not null then
    alter table public.app_user
      add constraint app_user_id_fkey foreign key (id)
      references auth.users (id) on delete restrict;
  else
    raise notice 'auth.users not found: app_user.id is unlinked (plain Postgres test database)';
  end if;
end $$;

alter table public.organisation
  add constraint organisation_verified_by_fkey
  foreign key (verified_by) references public.app_user (id);

create index organisation_kind_status_idx on public.organisation (kind, status);

-- ---------------------------------------------------------------- product
create table public.product (
  id                     uuid primary key default gen_random_uuid(),
  supplier_org_id        uuid not null references public.organisation(id) on delete restrict,
  name                   text not null check (length(btrim(name)) between 2 and 120),
  description            text,
  price_usd              numeric(12,2) not null check (price_usd > 0),
  default_capacity       integer not null default 1 check (default_capacity >= 1),
  default_commission_pct numeric(5,2) not null default 0
                           check (default_commission_pct >= 0 and default_commission_pct <= 100),
  is_active              boolean not null default true,
  is_seed_demo           boolean not null default false,
  created_by             uuid references public.app_user(id),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index product_supplier_idx on public.product (supplier_org_id);

-- ---------------------------------------------------------------- capacity_drop
create table public.capacity_drop (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.product(id) on delete restrict,
  supplier_org_id uuid not null references public.organisation(id) on delete restrict,
  service_date    date not null,
  service_time    time not null,
  seats_total     integer not null check (seats_total >= 1),
  seats_available integer not null default 0
                    check (seats_available >= 0 and seats_available <= seats_total),
  net_price_usd   numeric(12,2) check (net_price_usd > 0),
  commission_pct  numeric(5,2) not null check (commission_pct >= 0 and commission_pct <= 100),
  expires_at      timestamptz not null,
  status          public.drop_status not null default 'open',
  note            text,
  is_seed_demo    boolean not null default false,
  created_by      uuid references public.app_user(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index capacity_drop_live_idx on public.capacity_drop (status, expires_at);
create index capacity_drop_supplier_idx on public.capacity_drop (supplier_org_id, service_date);

-- ---------------------------------------------------------------- booking_request
create table public.booking_request (
  id             uuid primary key default gen_random_uuid(),
  drop_id        uuid not null references public.capacity_drop(id) on delete restrict,
  seller_org_id  uuid not null references public.organisation(id) on delete restrict,
  created_by     uuid references public.app_user(id),
  guest_name     text not null check (length(btrim(guest_name)) between 1 and 120),
  guest_contact  text not null check (length(btrim(guest_contact)) between 3 and 120),
  pax            integer not null check (pax >= 1 and pax <= 999),
  seller_note    text,
  status         public.request_status not null default 'pending',
  decided_at     timestamptz,
  decided_by     uuid references public.app_user(id),
  decline_reason text,
  is_seed_demo   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint decided_has_timestamp check ((status in ('accepted','declined')) = (decided_at is not null))
);

create index booking_request_drop_idx on public.booking_request (drop_id, status);
create index booking_request_seller_idx on public.booking_request (seller_org_id, created_at desc);
create index booking_request_supplier_lookup_idx on public.booking_request (drop_id, created_at desc);

-- ---------------------------------------------------------------- booking
create table public.booking (
  id              uuid primary key default gen_random_uuid(),
  request_id      uuid not null unique references public.booking_request(id) on delete restrict,
  drop_id         uuid not null references public.capacity_drop(id) on delete restrict,
  product_id      uuid not null references public.product(id) on delete restrict,
  supplier_org_id uuid not null references public.organisation(id) on delete restrict,
  seller_org_id   uuid not null references public.organisation(id) on delete restrict,
  guest_name      text not null,
  guest_contact   text not null,
  pax             integer not null check (pax >= 1),
  unit_price_usd  numeric(12,2) not null check (unit_price_usd > 0),
  gross_amount_usd numeric(12,2) generated always as (round(unit_price_usd * pax, 2)) stored,
  service_date    date not null,
  service_time    time not null,
  status          public.booking_status not null default 'confirmed',
  confirmed_at    timestamptz not null default now(),
  confirmed_by    uuid references public.app_user(id),
  is_seed_demo    boolean not null default false,
  created_at      timestamptz not null default now()
);

create index booking_supplier_idx on public.booking (supplier_org_id, confirmed_at desc);
create index booking_seller_idx on public.booking (seller_org_id, confirmed_at desc);

-- ---------------------------------------------------------------- commission_entry
create table public.commission_entry (
  id                   uuid primary key default gen_random_uuid(),
  booking_id           uuid not null unique references public.booking(id) on delete restrict,
  supplier_org_id      uuid not null references public.organisation(id) on delete restrict,
  seller_org_id        uuid not null references public.organisation(id) on delete restrict,
  period_month         date not null,
  gross_amount_usd     numeric(12,2) not null check (gross_amount_usd > 0),
  commission_pct       numeric(5,2) not null check (commission_pct >= 0 and commission_pct <= 100),
  commission_amount_usd numeric(12,2) not null check (commission_amount_usd >= 0),
  net_to_supplier_usd  numeric(12,2) not null check (net_to_supplier_usd >= 0),
  status               public.commission_status not null default 'owed',
  status_note          text,
  status_changed_by    uuid references public.app_user(id),
  status_changed_at    timestamptz,
  paid_at              timestamptz,
  is_seed_demo         boolean not null default false,
  created_at           timestamptz not null default now(),
  constraint commission_splits_gross
    check (gross_amount_usd = commission_amount_usd + net_to_supplier_usd),
  constraint period_is_first_of_month check (period_month = date_trunc('month', period_month)::date)
);

create index commission_entry_supplier_idx on public.commission_entry (supplier_org_id, period_month);
create index commission_entry_seller_idx on public.commission_entry (seller_org_id, period_month);
create index commission_entry_status_idx on public.commission_entry (status);

-- ---------------------------------------------------------------- audit_log
create table public.audit_log (
  id             bigserial primary key,
  org_id         uuid,
  actor_user_id  uuid,
  actor_role     text,
  action         text not null,
  entity_type    text not null,
  entity_id      uuid not null,
  before         jsonb,
  after          jsonb,
  context        jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);
create index audit_log_org_idx on public.audit_log (org_id, created_at desc);
create index audit_log_created_idx on public.audit_log (created_at desc);

-- ================================================================ guards

-- A user's role must match the kind of organisation they belong to.
create or replace function app.guard_app_user() returns trigger
language plpgsql as $$
declare
  v_kind public.org_kind;
begin
  select kind into v_kind from public.organisation where id = new.org_id;
  if v_kind is null then
    raise exception 'organisation % does not exist', new.org_id using errcode = '23503';
  end if;
  if new.role = 'admin' and v_kind <> 'platform' then
    raise exception 'admin users must belong to the platform organisation' using errcode = '23514';
  end if;
  if new.role <> 'admin' and v_kind::text <> new.role::text then
    raise exception 'role % does not match organisation kind %', new.role, v_kind using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.org_id <> old.org_id or new.role <> old.role or new.is_active <> old.is_active then
      if not app.is_admin() then
        raise exception 'cannot change organisation, role or active state of a user' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger app_user_guard
  before insert or update on public.app_user
  for each row execute function app.guard_app_user();

create trigger app_user_touch
  before update on public.app_user
  for each row execute function app.touch_updated_at();

-- Only an admin may verify, suspend or promote an organisation.
create or replace function app.guard_organisation() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and not app.is_admin() then
    if new.status <> old.status
       or new.kind <> old.kind
       or new.verified_at is distinct from old.verified_at
       or new.verified_by is distinct from old.verified_by
       or new.is_seed_demo <> old.is_seed_demo then
      raise exception 'only an admin can verify or suspend an organisation' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger organisation_guard
  before update on public.organisation
  for each row execute function app.guard_organisation();

create trigger organisation_touch
  before update on public.organisation
  for each row execute function app.touch_updated_at();

-- Products and drops may only belong to a supplier organisation.
create or replace function app.guard_supplier_reference() returns trigger
language plpgsql as $$
begin
  if not exists (
    select 1 from public.organisation
     where id = new.supplier_org_id and kind = 'supplier'
  ) then
    raise exception 'supplier_org_id must reference a supplier organisation' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger product_supplier_guard
  before insert or update on public.product
  for each row execute function app.guard_supplier_reference();

create trigger product_touch
  before update on public.product
  for each row execute function app.touch_updated_at();

-- A drop always opens with all of its released seats available; availability
-- then only falls. seats_total may shrink only down to what is already sold.
create or replace function app.guard_capacity_drop() returns trigger
language plpgsql as $$
declare
  v_sold integer;
begin
  if not exists (
    select 1 from public.organisation
     where id = new.supplier_org_id and kind = 'supplier'
  ) then
    raise exception 'supplier_org_id must reference a supplier organisation' using errcode = '23514';
  end if;

  if not exists (
    select 1 from public.product
     where id = new.product_id and supplier_org_id = new.supplier_org_id
  ) then
    raise exception 'product % does not belong to supplier %', new.product_id, new.supplier_org_id
      using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.seats_available := new.seats_total;
    if new.expires_at <= now() then
      raise exception 'expires_at must be in the future' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.product_id <> old.product_id or new.supplier_org_id <> old.supplier_org_id then
    raise exception 'a capacity drop cannot be moved to another product or supplier'
      using errcode = '23514';
  end if;

  v_sold := old.seats_total - old.seats_available;

  if new.seats_total <> old.seats_total then
    if new.seats_total < v_sold then
      raise exception 'seats_total cannot fall below the % seats already sold', v_sold
        using errcode = '23514';
    end if;
    new.seats_available := new.seats_total - v_sold;
  elsif new.seats_available > old.seats_available then
    -- Releasing seats back into an open drop is allowed only by the supplier.
    if not app.is_admin() and not exists (
      select 1 from public.organisation
       where id = new.supplier_org_id and kind = 'supplier'
         and id = app.current_org_id()
    ) then
      raise exception 'only the supplier can change seat availability' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger capacity_drop_guard
  before insert or update on public.capacity_drop
  for each row execute function app.guard_capacity_drop();

create trigger capacity_drop_touch
  before update on public.capacity_drop
  for each row execute function app.touch_updated_at();

create trigger booking_request_touch
  before update on public.booking_request
  for each row execute function app.touch_updated_at();

-- A booking is a commercial record: parties, quantities and prices never change.
create or replace function app.guard_booking_immutability() returns trigger
language plpgsql as $$
begin
  if new.request_id <> old.request_id
     or new.drop_id <> old.drop_id
     or new.product_id <> old.product_id
     or new.supplier_org_id <> old.supplier_org_id
     or new.seller_org_id <> old.seller_org_id
     or new.pax <> old.pax
     or new.unit_price_usd <> old.unit_price_usd
     or new.service_date <> old.service_date
     or new.service_time <> old.service_time then
    raise exception 'booking commercial terms are immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger booking_immutability
  before update on public.booking
  for each row execute function app.guard_booking_immutability();

create or replace function app.guard_commission_immutability() returns trigger
language plpgsql as $$
begin
  if new.booking_id <> old.booking_id
     or new.supplier_org_id <> old.supplier_org_id
     or new.seller_org_id <> old.seller_org_id
     or new.period_month <> old.period_month
     or new.gross_amount_usd <> old.gross_amount_usd
     or new.commission_pct <> old.commission_pct
     or new.commission_amount_usd <> old.commission_amount_usd
     or new.net_to_supplier_usd <> old.net_to_supplier_usd then
    raise exception 'commission amounts are immutable; only status may change'
      using errcode = '42501';
  end if;

  if new.status <> old.status and new.status_changed_at is null then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger commission_entry_immutability
  before update on public.commission_entry
  for each row execute function app.guard_commission_immutability();

create or replace function app.block_audit_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end;
$$;

create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function app.block_audit_mutation();

-- ================================================================ tenant helpers
-- PostgREST sets request.jwt.claims for the signed-in user; the tests set the
-- same setting, so these helpers behave identically under test and in the app.

create or replace function app.current_uid() returns uuid
language sql stable as $$
  select (nullif(btrim(coalesce(current_setting('request.jwt.claims', true), '')), '')::jsonb ->> 'sub')::uuid
$$;

create or replace function app.current_org_id() returns uuid
language sql stable security definer set search_path = public, app as $$
  select u.org_id from public.app_user u where u.id = app.current_uid() and u.is_active
$$;

create or replace function app.current_role() returns public.app_role
language sql stable security definer set search_path = public, app as $$
  select u.role from public.app_user u where u.id = app.current_uid() and u.is_active
$$;

create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce(
    (select u.role = 'admin' from public.app_user u where u.id = app.current_uid() and u.is_active),
    false)
$$;

create or replace function app.current_org_verified() returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce(
    (select o.status = 'verified' from public.organisation o where o.id = app.current_org_id()),
    false)
$$;

commit;
