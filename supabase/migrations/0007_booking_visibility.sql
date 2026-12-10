-- Zambezi Exchange :: 0007 — a booked product stays readable to both parties.
-- After seats run out the live-drop policies hide a drop and its product, but the
-- supplier and seller must still see what they sold and bought.
begin;

create or replace function app.org_has_booking_for_product(p_product uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from public.booking b
     where b.product_id = p_product
       and (b.supplier_org_id = app.current_org_id()
            or b.seller_org_id = app.current_org_id())
  );
$$;

create policy product_read_booked on public.product
  for select to authenticated
  using (app.org_has_booking_for_product(id));

revoke execute on function app.org_has_booking_for_product(uuid) from public, anon;
grant execute on function app.org_has_booking_for_product(uuid) to authenticated, service_role;

commit;
