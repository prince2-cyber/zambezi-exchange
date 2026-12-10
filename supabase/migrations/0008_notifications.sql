-- Zambezi Exchange :: 0008 — in-app notifications.
-- Email to a real guest or partner is not possible yet: there is no verified
-- sending domain, and the MVP must not collect more personal data. So a request
-- and its outcome write a notification row for the affected organisation.
-- Rows are written by a trigger only; users can read their own and mark them read.
begin;

create table public.notification (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organisation(id) on delete restrict,
  kind        text not null,
  title       text not null,
  body        text,
  entity_type text,
  entity_id   uuid,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index notification_org_idx on public.notification (org_id, created_at desc);
create index notification_unread_idx on public.notification (org_id) where read_at is null;

alter table public.notification enable row level security;

create policy notification_read on public.notification
  for select to authenticated
  using (org_id = app.current_org_id() or app.is_admin());

-- Only these three notifications exist in the MVP. No user content is copied
-- beyond the guest name the two parties already share.
create or replace function app.notify_request_event() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare
  v_supplier uuid;
  v_product  text;
begin
  select d.supplier_org_id, p.name
    into v_supplier, v_product
    from public.capacity_drop d
    join public.product p on p.id = d.product_id
   where d.id = new.drop_id;

  if tg_op = 'INSERT' then
    insert into public.notification (org_id, kind, title, body, entity_type, entity_id)
    values (
      v_supplier,
      'request.created',
      'New seat request',
      concat_ws(' · ', v_product, new.guest_name, new.pax || ' seat' || case when new.pax = 1 then '' else 's' end),
      'booking_request',
      new.id
    );
    return new;
  end if;

  if new.status is distinct from old.status and new.status in ('accepted', 'declined') then
    insert into public.notification (org_id, kind, title, body, entity_type, entity_id)
    values (
      new.seller_org_id,
      'request.' || new.status::text,
      case new.status when 'accepted' then 'Booking confirmed' else 'Request declined' end,
      concat_ws(' · ', v_product, new.guest_name, new.pax || ' seat' || case when new.pax = 1 then '' else 's' end),
      'booking_request',
      new.id
    );
  end if;

  return new;
end;
$$;

create trigger booking_request_notify
  after insert or update on public.booking_request
  for each row execute function app.notify_request_event();

-- One call from the bell: everything unread for this organisation is read.
create or replace function public.mark_notifications_read() returns integer
language plpgsql security definer set search_path = public, app as $$
declare
  v_org uuid := app.current_org_id();
  v_n integer;
begin
  if v_org is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  update public.notification
     set read_at = now()
   where org_id = v_org and read_at is null;

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

grant select on public.notification to authenticated;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated, service_role;

commit;
