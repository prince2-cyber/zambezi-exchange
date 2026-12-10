-- Zambezi Exchange :: 0003 — Row-Level Security and grants.
-- Principles:
--   * tenant isolation is enforced by policy, never by application filters
--   * no DELETE privilege exists for anon/authenticated on any table
--   * trusted writes happen only inside SECURITY DEFINER functions (0002)
begin;

-- ================================================================ enable RLS
alter table public.organisation     enable row level security;
alter table public.app_user         enable row level security;
alter table public.product          enable row level security;
alter table public.capacity_drop    enable row level security;
alter table public.booking_request  enable row level security;
alter table public.booking          enable row level security;
alter table public.commission_entry enable row level security;
alter table public.audit_log        enable row level security;

-- ================================================================ organisation
create policy organisation_read on public.organisation
  for select to authenticated
  using (id = app.current_org_id() or app.is_admin());

-- Sign-up goes through signup_create_org(); pending orgs can edit their own
-- contact details but never their status (guard trigger in 0001).
create policy organisation_update_own on public.organisation
  for update to authenticated
  using (id = app.current_org_id())
  with check (id = app.current_org_id());

-- ================================================================ app_user
create policy app_user_read on public.app_user
  for select to authenticated
  using (id = app.current_uid() or org_id = app.current_org_id() or app.is_admin());

create policy app_user_update_self on public.app_user
  for update to authenticated
  using (id = app.current_uid())
  with check (id = app.current_uid());

-- A policy that reads another table feeds that table's policies back into
-- itself: product -> capacity_drop -> product is "infinite recursion detected
-- in policy". These helpers are security definer, so they see the tables
-- without re-entering the policies of the caller.
create or replace function app.product_on_live_drop(p_product uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1
      from public.capacity_drop d
      join public.organisation o on o.id = d.supplier_org_id
     where d.product_id = p_product
       and d.status = 'open'
       and d.expires_at > now()
       and d.seats_available > 0
       and o.status = 'verified'
  );
$$;

create or replace function app.org_is_verified(p_org uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from public.organisation o
     where o.id = p_org and o.status = 'verified'
  );
$$;

create or replace function app.org_owns_product(p_product uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from public.product p
     where p.id = p_product
       and p.supplier_org_id = app.current_org_id()
  );
$$;

-- ================================================================ product
create policy product_read on public.product
  for select to authenticated
  using (
    supplier_org_id = app.current_org_id()
    or app.is_admin()
    or app.product_on_live_drop(product.id)
  );

create policy product_insert_supplier on public.product
  for insert to authenticated
  with check (
    app.current_role() = 'supplier'
    and supplier_org_id = app.current_org_id()
    and app.current_org_verified()
  );

create policy product_update_supplier on public.product
  for update to authenticated
  using (supplier_org_id = app.current_org_id() and app.current_role() = 'supplier')
  with check (supplier_org_id = app.current_org_id());

-- ================================================================ capacity_drop
create policy capacity_drop_read on public.capacity_drop
  for select to authenticated
  using (
    supplier_org_id = app.current_org_id()
    or app.is_admin()
    or (
      app.current_role() = 'seller'
      and status = 'open'
      and expires_at > now()
      and seats_available > 0
      and app.org_is_verified(supplier_org_id)
    )
  );

create policy capacity_drop_insert_supplier on public.capacity_drop
  for insert to authenticated
  with check (
    app.current_role() = 'supplier'
    and supplier_org_id = app.current_org_id()
    and app.current_org_verified()
    and app.org_owns_product(product_id)
  );

create policy capacity_drop_update_supplier on public.capacity_drop
  for update to authenticated
  using (supplier_org_id = app.current_org_id() and app.current_role() = 'supplier')
  with check (supplier_org_id = app.current_org_id());

-- ================================================================ booking_request
-- Read: the requesting seller, the supplier who owns the drop, admins.
-- Write: no direct policies. create/withdraw/accept/decline are 0002 functions.
create policy booking_request_read on public.booking_request
  for select to authenticated
  using (
    seller_org_id = app.current_org_id()
    or app.is_admin()
    or exists (
      select 1 from public.capacity_drop d
       where d.id = booking_request.drop_id
         and d.supplier_org_id = app.current_org_id()
    )
  );

-- ================================================================ booking
create policy booking_read on public.booking
  for select to authenticated
  using (
    supplier_org_id = app.current_org_id()
    or seller_org_id = app.current_org_id()
    or app.is_admin()
  );

-- ================================================================ commission_entry
create policy commission_entry_read on public.commission_entry
  for select to authenticated
  using (
    supplier_org_id = app.current_org_id()
    or seller_org_id = app.current_org_id()
    or app.is_admin()
  );

-- ================================================================ audit_log
create policy audit_log_read on public.audit_log
  for select to authenticated
  using (
    app.is_admin()
    or org_id = app.current_org_id()
    or (org_id is null and actor_user_id = app.current_uid())
  );

-- ================================================================ grants
revoke all on all tables in schema public from anon;

grant select on
  public.organisation, public.app_user, public.product, public.capacity_drop,
  public.booking_request, public.booking, public.commission_entry, public.audit_log
  to authenticated;

-- Supplier-managed writes. Column lists deliberately exclude seats_available,
-- is_seed_demo, org ids, statuses that only functions may set, and every
-- monetary column on booking / commission_entry.
grant insert (supplier_org_id, name, description, price_usd, default_capacity,
              default_commission_pct, is_active, created_by)
  on public.product to authenticated;
grant update (name, description, price_usd, default_capacity, default_commission_pct,
              is_active, updated_at)
  on public.product to authenticated;

grant insert (product_id, supplier_org_id, service_date, service_time, seats_total,
              net_price_usd, commission_pct, expires_at, status, note, created_by)
  on public.capacity_drop to authenticated;
grant update (service_date, service_time, seats_total, net_price_usd, commission_pct,
              expires_at, status, note, updated_at)
  on public.capacity_drop to authenticated;

grant update (name, city, contact_name, contact_email, contact_phone, updated_at)
  on public.organisation to authenticated;
grant update (full_name, phone, updated_at)
  on public.app_user to authenticated;

-- No INSERT/UPDATE grant on booking_request, booking, commission_entry, audit_log.
grant select on public.audit_log to service_role;
grant all on all tables in schema public to service_role;

-- ================================================================ function grants
revoke execute on all functions in schema app from public, anon;
revoke execute on all functions in schema public from public, anon;

grant execute on all functions in schema app to authenticated, service_role;

grant execute on function public.signup_create_org(text, public.org_kind, text, text, text, text) to authenticated;
grant execute on function public.admin_verify_organisation(uuid) to authenticated;
grant execute on function public.create_booking_request(uuid, text, text, integer, text) to authenticated;
grant execute on function public.accept_booking_request(uuid) to authenticated;
grant execute on function public.decline_booking_request(uuid, text) to authenticated;
grant execute on function public.withdraw_booking_request(uuid) to authenticated;
grant execute on function public.set_commission_status(uuid, public.commission_status, text) to authenticated;

commit;
