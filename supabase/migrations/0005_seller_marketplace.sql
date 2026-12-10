-- Zambezi Exchange :: 0005 — what a seller needs to browse and request.
-- Two narrow additions, both read-only:
--   * verified organisations are a trading directory inside the network
--   * a seller keeps sight of a drop they have requested, even after its seats
--     run out or it closes (so their request list stays readable)
begin;

-- Sellers must see who owns a drop. Only verified organisations are exposed,
-- and only to another verified organisation.
create policy organisation_read_verified on public.organisation
  for select to authenticated
  using (status = 'verified' and app.current_org_verified());

-- Security definer, because a policy on capacity_drop may not read a table
-- whose policy reads capacity_drop (see the recursion note in 0003).
create or replace function app.seller_has_request_on_drop(p_drop uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from public.booking_request r
     where r.drop_id = p_drop
       and r.seller_org_id = app.current_org_id()
  );
$$;

create policy capacity_drop_read_requested on public.capacity_drop
  for select to authenticated
  using (app.current_role() = 'seller' and app.seller_has_request_on_drop(id));

revoke execute on function app.seller_has_request_on_drop(uuid) from public, anon;
grant execute on function app.seller_has_request_on_drop(uuid) to authenticated, service_role;

commit;
