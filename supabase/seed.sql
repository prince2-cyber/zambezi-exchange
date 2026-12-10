-- Zambezi Exchange :: seed data.
-- EVERY ROW HERE IS FAKE. Names are prefixed "FAKE —" and every row carries
-- is_seed_demo = true, which the UI uses to show a DEMO DATA banner.
-- No real partner, price, commission rate or regulation is represented.
-- User accounts are NOT seeded: they require auth.users rows, created in Step 2
-- through Supabase auth. Bookings below are attached to organisations only.
begin;

-- ---------------------------------------------------------------- organisations
insert into public.organisation (id, name, kind, status, city, contact_name, contact_email, contact_phone, is_seed_demo, verified_at)
values
  ('99999999-9999-4999-8999-000000000001', 'Zambezi Exchange (platform)', 'platform', 'verified',
   'Victoria Falls', 'Platform Admin', 'admin@example.invalid', null, true, now()),

  ('11111111-1111-4111-8111-000000000001', 'FAKE — Zambezi Sunset Cruises (DEMO)', 'supplier', 'verified',
   'Victoria Falls', 'Demo Supplier One', 'sunset@example.invalid', '+263000000001', true, now()),

  ('22222222-2222-4222-8222-000000000002', 'FAKE — Falls Adventure Rafting (DEMO)', 'supplier', 'verified',
   'Victoria Falls', 'Demo Supplier Two', 'rafting@example.invalid', '+263000000002', true, now()),

  ('33333333-3333-4333-8333-000000000003', 'FAKE — Ilala Front Desk (DEMO)', 'seller', 'verified',
   'Victoria Falls', 'Demo Seller One', 'frontdesk@example.invalid', '+263000000003', true, now()),

  ('44444444-4444-4444-8444-000000000004', 'FAKE — Vic Falls Travel Desk (DEMO)', 'seller', 'verified',
   'Victoria Falls', 'Demo Seller Two', 'traveldesk@example.invalid', '+263000000004', true, now()),

  ('55555555-5555-4555-8555-000000000005', 'FAKE — Unverified Test Lodge (DEMO)', 'seller', 'pending',
   'Victoria Falls', 'Demo Pending Org', 'pending@example.invalid', null, true, null)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- products
insert into public.product (id, supplier_org_id, name, description, price_usd, default_capacity, default_commission_pct, is_seed_demo)
values
  ('a1111111-1111-4111-8111-000000000001', '11111111-1111-4111-8111-000000000001',
   'FAKE — Sunset Cruise (DEMO)', 'Two-hour sunset cruise, drinks included. Demo product.', 45.00, 20, 12.00, true),

  ('a1111111-1111-4111-8111-000000000002', '11111111-1111-4111-8111-000000000001',
   'FAKE — Sunrise Cruise (DEMO)', 'Early morning cruise. Demo product.', 30.00, 16, 15.00, true),

  ('a2222222-2222-4222-8222-000000000003', '22222222-2222-4222-8222-000000000002',
   'FAKE — Half-Day Rafting (DEMO)', 'Grade 5 rafting, demo product.', 120.00, 8, 10.00, true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- capacity drops
insert into public.capacity_drop
  (id, product_id, supplier_org_id, service_date, service_time, seats_total, net_price_usd,
   commission_pct, expires_at, status, note, is_seed_demo)
values
  ('d1111111-1111-4111-8111-000000000001', 'a1111111-1111-4111-8111-000000000001',
   '11111111-1111-4111-8111-000000000001', current_date, time '16:30', 12, 39.60, 12.00,
   now() + interval '6 hours', 'open', 'FAKE — boat leaves the jetty 16:15 sharp (DEMO)', true),

  ('d1111111-1111-4111-8111-000000000002', 'a1111111-1111-4111-8111-000000000002',
   '11111111-1111-4111-8111-000000000001', current_date + 1, time '06:00', 6, 25.50, 15.00,
   now() + interval '20 hours', 'open', 'FAKE — early pickup from the lodge (DEMO)', true),

  ('d2222222-2222-4222-8222-000000000003', 'a2222222-2222-4222-8222-000000000003',
   '22222222-2222-4222-8222-000000000002', current_date + 1, time '08:00', 4, 108.00, 10.00,
   now() + interval '20 hours', 'open', 'FAKE — minimum 2 pax to run (DEMO)', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- one confirmed example
-- Ledger maths: 2 pax x USD 45.00 = USD 90.00 gross, 12% commission = USD 10.80,
-- supplier keeps USD 79.20. FAKE numbers, for demo only.
insert into public.booking_request
  (id, drop_id, seller_org_id, guest_name, guest_contact, pax, seller_note, status, decided_at, decline_reason, is_seed_demo)
values
  ('e1111111-1111-4111-8111-000000000001', 'd1111111-1111-4111-8111-000000000001',
   '33333333-3333-4333-8333-000000000003', 'FAKE Guest A (DEMO)', '+263000000999', 2,
   'FAKE — honeymoon couple (DEMO)', 'accepted', now(), null, true)
on conflict (id) do nothing;

insert into public.booking
  (id, request_id, drop_id, product_id, supplier_org_id, seller_org_id, guest_name, guest_contact,
   pax, unit_price_usd, service_date, service_time, status, is_seed_demo)
select
  'b1111111-1111-4111-8111-000000000001', r.id, d.id, d.product_id, d.supplier_org_id, r.seller_org_id,
  r.guest_name, r.guest_contact, r.pax, p.price_usd, d.service_date, d.service_time, 'confirmed', true
from public.booking_request r
join public.capacity_drop d on d.id = r.drop_id
join public.product p on p.id = d.product_id
where r.id = 'e1111111-1111-4111-8111-000000000001'
on conflict (id) do nothing;

-- Seats already sold on that demo drop.
update public.capacity_drop
   set seats_available = seats_total - 2
 where id = 'd1111111-1111-4111-8111-000000000001';

insert into public.commission_entry
  (id, booking_id, supplier_org_id, seller_org_id, period_month, gross_amount_usd,
   commission_pct, commission_amount_usd, net_to_supplier_usd, status, is_seed_demo)
select
  'c1111111-1111-4111-8111-000000000001', b.id, b.supplier_org_id, b.seller_org_id,
  date_trunc('month', b.service_date)::date, b.gross_amount_usd,
  d.commission_pct, round(b.gross_amount_usd * d.commission_pct / 100.0, 2),
  b.gross_amount_usd - round(b.gross_amount_usd * d.commission_pct / 100.0, 2),
  'owed', true
from public.booking b
join public.capacity_drop d on d.id = b.drop_id
where b.id = 'b1111111-1111-4111-8111-000000000001'
on conflict (id) do nothing;

commit;
