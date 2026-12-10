-- Zambezi Exchange :: 0004 — append-only audit trail.
-- Every row change on a business table writes an audit row from a trigger, so a
-- forgotten call in application code cannot create an untraceable change.
-- Semantic events (booking.confirmed, commission.paid) are added by the 0002
-- functions on top of these row snapshots.
begin;

create or replace function app.audit_row() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare
  v_action text;
  v_entity uuid;
  v_before jsonb;
  v_after  jsonb;
  v_org    uuid;
begin
  if tg_op = 'DELETE' then
    v_action := lower(tg_table_name) || '.deleted';
    v_before := to_jsonb(old);
    v_entity := old.id;
  elsif tg_op = 'UPDATE' then
    v_action := lower(tg_table_name) || '.updated';
    v_before := to_jsonb(old);
    v_after  := to_jsonb(new);
    v_entity := new.id;
  else
    v_action := lower(tg_table_name) || '.created';
    v_after  := to_jsonb(new);
    v_entity := new.id;
  end if;

  v_org := coalesce(
    (v_after ->> 'supplier_org_id')::uuid,
    (v_after ->> 'seller_org_id')::uuid,
    (v_after ->> 'org_id')::uuid,
    (v_before ->> 'supplier_org_id')::uuid,
    (v_before ->> 'seller_org_id')::uuid,
    (v_before ->> 'org_id')::uuid
  );

  if v_org is null and tg_table_name = 'organisation' then
    v_org := coalesce(v_after ->> 'id', v_before ->> 'id')::uuid;
  end if;

  insert into public.audit_log (org_id, actor_user_id, actor_role, action, entity_type, entity_id, before, after)
  values (v_org, app.current_uid(), app.current_role()::text, v_action, tg_table_name, v_entity, v_before, v_after);

  return null;
end;
$$;

create trigger organisation_audit
  after insert or update or delete on public.organisation
  for each row execute function app.audit_row();

create trigger product_audit
  after insert or update or delete on public.product
  for each row execute function app.audit_row();

create trigger capacity_drop_audit
  after insert or update or delete on public.capacity_drop
  for each row execute function app.audit_row();

create trigger booking_request_audit
  after insert or update or delete on public.booking_request
  for each row execute function app.audit_row();

create trigger booking_audit
  after insert or update or delete on public.booking
  for each row execute function app.audit_row();

create trigger commission_entry_audit
  after insert or update or delete on public.commission_entry
  for each row execute function app.audit_row();

commit;
