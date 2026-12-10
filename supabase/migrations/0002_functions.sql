-- Zambezi Exchange :: 0002 — state transitions and onboarding, as SECURITY DEFINER
-- functions. Every write that must be trusted lives here; RLS grants no direct
-- INSERT/UPDATE on booking_request, booking or commission_entry.
begin;

-- ---------------------------------------------------------------- audit helper
create or replace function app.log_event(
  p_action      text,
  p_entity_type text,
  p_entity_id   uuid,
  p_org_id      uuid,
  p_context     jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public, app as $$
begin
  insert into public.audit_log (org_id, actor_user_id, actor_role, action, entity_type, entity_id, context)
  values (p_org_id, app.current_uid(), app.current_role()::text, p_action, p_entity_type, p_entity_id, p_context);
end;
$$;

-- ---------------------------------------------------------------- onboarding
-- Creates a pending organisation and links the caller to it in one step, so a
-- user can never attach themselves to somebody else's organisation. Admin
-- verification is manual (see admin_verify_organisation).
create or replace function public.signup_create_org(
  p_org_name  text,
  p_kind      public.org_kind,
  p_full_name text,
  p_email     text default null,
  p_phone     text default null,
  p_city      text default 'Victoria Falls'
) returns uuid
language plpgsql security definer set search_path = public, app as $$
declare
  v_uid uuid := app.current_uid();
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_kind not in ('supplier', 'seller') then
    raise exception 'only supplier or seller organisations can self-register' using errcode = '42501';
  end if;
  if exists (select 1 from public.app_user where id = v_uid) then
    raise exception 'this account is already linked to an organisation' using errcode = '23505';
  end if;
  if coalesce(btrim(p_email), '') = '' and coalesce(btrim(p_phone), '') = '' then
    raise exception 'an email address or phone number is required' using errcode = '23514';
  end if;

  insert into public.organisation (name, kind, status, city, contact_email, contact_phone)
  values (btrim(p_org_name), p_kind, 'pending', coalesce(nullif(btrim(p_city), ''), 'Victoria Falls'),
          p_email, p_phone)
  returning id into v_org;

  insert into public.app_user (id, org_id, role, full_name, email, phone)
  values (v_uid, v_org, p_kind::text::public.app_role, btrim(p_full_name), p_email, p_phone);

  perform app.log_event('organisation.registered', 'organisation', v_org, v_org,
                        jsonb_build_object('kind', p_kind, 'status', 'pending'));

  return v_org;
end;
$$;

-- Admin-only verification. RLS blocks direct status updates, so this is the
-- only path from pending to verified.
create or replace function public.admin_verify_organisation(p_org_id uuid)
returns public.organisation
language plpgsql security definer set search_path = public, app as $$
declare
  v_org public.organisation;
begin
  if not app.is_admin() then
    raise exception 'only an admin can verify organisations' using errcode = '42501';
  end if;

  update public.organisation
     set status = 'verified', verified_at = now(), verified_by = app.current_uid()
   where id = p_org_id and status <> 'verified'
  returning * into v_org;

  if v_org.id is null then
    select * into v_org from public.organisation where id = p_org_id;
    if v_org.id is null then
      raise exception 'organisation not found' using errcode = 'P0002';
    end if;
    return v_org;
  end if;

  perform app.log_event('organisation.verified', 'organisation', v_org.id, v_org.id, '{}'::jsonb);
  return v_org;
end;
$$;

-- ---------------------------------------------------------------- seller requests
create or replace function public.create_booking_request(
  p_drop_id       uuid,
  p_guest_name    text,
  p_guest_contact text,
  p_pax           integer,
  p_note          text default null
) returns public.booking_request
language plpgsql security definer set search_path = public, app as $$
declare
  v_uid  uuid := app.current_uid();
  v_org  uuid := app.current_org_id();
  v_role public.app_role := app.current_role();
  v_drop public.capacity_drop;
  v_req  public.booking_request;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if v_role is distinct from 'seller' then
    raise exception 'only sellers can request bookings' using errcode = '42501';
  end if;
  if not app.current_org_verified() then
    raise exception 'your organisation is awaiting verification' using errcode = '42501';
  end if;
  if coalesce(btrim(p_guest_name), '') = '' or coalesce(btrim(p_guest_contact), '') = '' then
    raise exception 'guest name and contact are required' using errcode = '23514';
  end if;
  if p_pax is null or p_pax < 1 then
    raise exception 'pax must be at least 1' using errcode = '23514';
  end if;

  select * into v_drop from public.capacity_drop where id = p_drop_id;
  if v_drop.id is null then
    raise exception 'capacity drop not found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.organisation
     where id = v_drop.supplier_org_id and status = 'verified'
  ) then
    raise exception 'the supplier is not verified yet' using errcode = '42501';
  end if;
  if v_drop.status <> 'open' or v_drop.expires_at <= now() then
    raise exception 'this drop is no longer open' using errcode = 'P0001';
  end if;
  if p_pax > v_drop.seats_available then
    raise exception 'only % seat(s) left on this drop', v_drop.seats_available using errcode = 'P0001';
  end if;

  insert into public.booking_request
    (drop_id, seller_org_id, created_by, guest_name, guest_contact, pax, seller_note)
  values
    (p_drop_id, v_org, v_uid, btrim(p_guest_name), btrim(p_guest_contact), p_pax, nullif(btrim(p_note), ''))
  returning * into v_req;

  perform app.log_event('booking_request.created', 'booking_request', v_req.id, v_org,
                        jsonb_build_object('drop_id', p_drop_id, 'pax', p_pax));

  return v_req;
end;
$$;

-- ---------------------------------------------------------------- accept (the gate)
-- One transaction: lock request, lock drop, conditional seat decrement, booking,
-- commission, audit. If the seats are gone, the whole thing rolls back and no
-- booking or ledger row exists.
create or replace function public.accept_booking_request(p_request_id uuid)
returns public.booking
language plpgsql security definer set search_path = public, app as $$
declare
  v_uid    uuid := app.current_uid();
  v_org    uuid := app.current_org_id();
  v_role   public.app_role := app.current_role();
  v_req    public.booking_request;
  v_drop   public.capacity_drop;
  v_prod   public.product;
  v_book   public.booking;
  v_left   integer;
  v_gross  numeric(12,2);
  v_comm   numeric(12,2);
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_req from public.booking_request where id = p_request_id for update;
  if v_req.id is null then
    raise exception 'booking request not found' using errcode = 'P0002';
  end if;
  if v_role is distinct from 'supplier' or v_req.status <> 'pending' then
    if v_role is distinct from 'supplier' then
      raise exception 'only the supplier can confirm a booking request' using errcode = '42501';
    end if;
    raise exception 'this request is already %', v_req.status using errcode = 'P0001';
  end if;

  select * into v_drop from public.capacity_drop where id = v_req.drop_id for update;
  if v_drop.supplier_org_id <> v_org then
    raise exception 'this capacity drop belongs to another supplier' using errcode = '42501';
  end if;
  if v_drop.status <> 'open' then
    raise exception 'this drop is %', v_drop.status using errcode = 'P0001';
  end if;
  if v_drop.expires_at <= now() then
    raise exception 'this drop has expired' using errcode = 'P0001';
  end if;

  -- THE gate. Under READ COMMITTED a concurrent accept for the same seat blocks
  -- on this row, re-checks the predicate and updates 0 rows: one winner only.
  update public.capacity_drop
     set seats_available = seats_available - v_req.pax
   where id = v_drop.id
     and seats_available >= v_req.pax
  returning * into v_drop;

  if v_drop.id is null then
    select seats_available into v_left from public.capacity_drop where id = v_req.drop_id;
    raise exception 'insufficient seats: % left, % requested', coalesce(v_left, 0), v_req.pax
      using errcode = 'P0001';
  end if;

  select * into v_prod from public.product where id = v_drop.product_id;

  v_gross := round(v_prod.price_usd * v_req.pax, 2);
  v_comm  := round(v_gross * v_drop.commission_pct / 100.0, 2);

  insert into public.booking
    (request_id, drop_id, product_id, supplier_org_id, seller_org_id, guest_name, guest_contact,
     pax, unit_price_usd, service_date, service_time, confirmed_by)
  values
    (v_req.id, v_drop.id, v_drop.product_id, v_drop.supplier_org_id, v_req.seller_org_id,
     v_req.guest_name, v_req.guest_contact, v_req.pax, v_prod.price_usd,
     v_drop.service_date, v_drop.service_time, v_uid)
  returning * into v_book;

  insert into public.commission_entry
    (booking_id, supplier_org_id, seller_org_id, period_month, gross_amount_usd,
     commission_pct, commission_amount_usd, net_to_supplier_usd)
  values
    (v_book.id, v_book.supplier_org_id, v_book.seller_org_id,
     date_trunc('month', v_book.service_date)::date, v_gross,
     v_drop.commission_pct, v_comm, v_gross - v_comm);

  update public.booking_request
     set status = 'accepted', decided_at = now(), decided_by = v_uid
   where id = v_req.id;

  perform app.log_event('booking.confirmed', 'booking', v_book.id, v_book.supplier_org_id,
    jsonb_build_object('request_id', v_req.id, 'drop_id', v_drop.id, 'seller_org_id', v_book.seller_org_id,
                       'pax', v_book.pax, 'gross_usd', v_gross, 'commission_usd', v_comm,
                       'seats_available_after', v_drop.seats_available));

  return v_book;
end;
$$;

create or replace function public.decline_booking_request(p_request_id uuid, p_reason text default null)
returns public.booking_request
language plpgsql security definer set search_path = public, app as $$
declare
  v_uid  uuid := app.current_uid();
  v_org  uuid := app.current_org_id();
  v_role public.app_role := app.current_role();
  v_req  public.booking_request;
  v_supplier uuid;
begin
  select r.* into v_req from public.booking_request r where r.id = p_request_id for update;
  if v_req.id is null then
    raise exception 'booking request not found' using errcode = 'P0002';
  end if;
  select d.supplier_org_id into v_supplier from public.capacity_drop d where d.id = v_req.drop_id;

  if v_role is distinct from 'supplier' or v_supplier <> v_org then
    raise exception 'only the supplier can decline this request' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'this request is already %', v_req.status using errcode = 'P0001';
  end if;

  update public.booking_request
     set status = 'declined', decided_at = now(), decided_by = v_uid,
         decline_reason = nullif(btrim(p_reason), '')
   where id = p_request_id
  returning * into v_req;

  perform app.log_event('booking_request.declined', 'booking_request', v_req.id, v_supplier,
                        jsonb_build_object('reason', v_req.decline_reason));
  return v_req;
end;
$$;

create or replace function public.withdraw_booking_request(p_request_id uuid)
returns public.booking_request
language plpgsql security definer set search_path = public, app as $$
declare
  v_uid uuid := app.current_uid();
  v_org uuid := app.current_org_id();
  v_req public.booking_request;
begin
  select * into v_req from public.booking_request where id = p_request_id for update;
  if v_req.id is null then
    raise exception 'booking request not found' using errcode = 'P0002';
  end if;
  if v_req.seller_org_id <> v_org then
    raise exception 'only the requesting seller can withdraw' using errcode = '42501';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'this request is already %', v_req.status using errcode = 'P0001';
  end if;

  update public.booking_request
     set status = 'withdrawn', decided_at = now(), decided_by = v_uid
   where id = p_request_id
  returning * into v_req;

  perform app.log_event('booking_request.withdrawn', 'booking_request', v_req.id, v_org, '{}'::jsonb);
  return v_req;
end;
$$;

-- ---------------------------------------------------------------- commission status
-- Either party may record paid or disputed. No money moves: this is a record.
create or replace function public.set_commission_status(
  p_entry_id uuid,
  p_status   public.commission_status,
  p_note     text default null
) returns public.commission_entry
language plpgsql security definer set search_path = public, app as $$
declare
  v_uid   uuid := app.current_uid();
  v_org   uuid := app.current_org_id();
  v_entry public.commission_entry;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_entry from public.commission_entry where id = p_entry_id for update;
  if v_entry.id is null then
    raise exception 'commission entry not found' using errcode = 'P0002';
  end if;
  if v_entry.supplier_org_id <> v_org and v_entry.seller_org_id <> v_org then
    raise exception 'this commission entry is not yours' using errcode = '42501';
  end if;
  if v_entry.status = p_status then
    return v_entry;
  end if;
  if not (
    (v_entry.status = 'owed'     and p_status in ('paid', 'disputed')) or
    (v_entry.status = 'paid'     and p_status = 'disputed') or
    (v_entry.status = 'disputed' and p_status = 'paid')
  ) then
    raise exception 'cannot move a commission entry from % to %', v_entry.status, p_status
      using errcode = 'P0001';
  end if;

  update public.commission_entry
     set status = p_status,
         status_note = nullif(btrim(p_note), ''),
         status_changed_by = v_uid,
         status_changed_at = now(),
         paid_at = case when p_status = 'paid' then now() else paid_at end
   where id = p_entry_id
  returning * into v_entry;

  perform app.log_event('commission.' || p_status::text, 'commission_entry', v_entry.id, v_org,
                        jsonb_build_object('note', v_entry.status_note,
                                           'booking_id', v_entry.booking_id));
  return v_entry;
end;
$$;

commit;
