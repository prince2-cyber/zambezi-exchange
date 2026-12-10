#!/usr/bin/env node
// Offline behavioural smoke test: runs the request → accept → ledger flow in an
// in-process Postgres (PGlite). Proves the functions execute and the maths is
// right. It does NOT prove RLS isolation or concurrency — those need
// DATABASE_URL and are covered by tests/db.test.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const root = process.cwd();
const db = new PGlite();
const failures = [];

async function step(name, fn) {
  try {
    await fn();
    console.log(`ok     ${name}`);
  } catch (err) {
    failures.push(name);
    console.error(`FAIL   ${name}\n       ${err.message}`);
  }
}

async function setUser(id) {
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: id, role: 'authenticated' }),
  ]);
}

for (const file of readdirSync(path.join(root, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(path.join(root, 'supabase', 'migrations', file), 'utf8'));
}
await db.exec(readFileSync(path.join(root, 'supabase', 'seed.sql'), 'utf8'));

const ids = {
  supplierOrg: 'aa000000-0000-4000-8000-000000000001',
  sellerOrg: 'aa000000-0000-4000-8000-000000000002',
  supplierUser: 'bb000000-0000-4000-8000-000000000001',
  sellerUser: 'bb000000-0000-4000-8000-000000000002',
  product: 'cc000000-0000-4000-8000-000000000001',
  drop: 'cc000000-0000-4000-8000-000000000002',
};

await db.exec(`
  insert into organisation (id, name, kind, status, contact_email, verified_at)
  values ('${ids.supplierOrg}', 'TEST — Smoke Supplier', 'supplier', 'verified', 'a@example.invalid', now()),
         ('${ids.sellerOrg}',   'TEST — Smoke Seller',   'seller',   'verified', 'b@example.invalid', now());

  insert into app_user (id, org_id, role, full_name, email)
  values ('${ids.supplierUser}', '${ids.supplierOrg}', 'supplier', 'Smoke Supplier', 's@example.invalid'),
         ('${ids.sellerUser}',   '${ids.sellerOrg}',   'seller',   'Smoke Seller',   'r@example.invalid');

  insert into product (id, supplier_org_id, name, price_usd, default_capacity, default_commission_pct)
  values ('${ids.product}', '${ids.supplierOrg}', 'TEST — Smoke Product', 45.00, 10, 12.00);

  insert into capacity_drop (id, product_id, supplier_org_id, service_date, service_time,
                             seats_total, commission_pct, expires_at)
  values ('${ids.drop}', '${ids.product}', '${ids.supplierOrg}', current_date + 1, '16:30',
          3, 12.00, now() + interval '6 hours');
`);

let requestId;
let bookingId;
await step('seed drop opens with all released seats available', async () => {
  const { rows } = await db.query('select seats_total, seats_available from capacity_drop where id = $1', [ids.drop]);
  assert.equal(rows[0].seats_total, 3);
  assert.equal(rows[0].seats_available, 3, 'guard should set availability to seats_total on insert');
});

await step('seller creates a booking request', async () => {
  await setUser(ids.sellerUser);
  const { rows } = await db.query(
    `select x.* from public.create_booking_request($1, $2, $3, $4, null) x`,
    [ids.drop, 'Smoke Guest', '+263000000000', 2],
  );
  assert.equal(rows[0].status, 'pending');
  assert.equal(rows[0].pax, 2);
  requestId = rows[0].id;
});

await step('seller cannot request more seats than are available', async () => {
  await setUser(ids.sellerUser);
  await assert.rejects(
    () => db.query(`select public.create_booking_request($1, 'X', 'y', 5, null)`, [ids.drop]),
    /only 3 seat/,
  );
});

await step('supplier accepts: booking, ledger and seat count are correct', async () => {
  await setUser(ids.supplierUser);
  const { rows } = await db.query(`select x.* from public.accept_booking_request($1) x`, [requestId]);
  bookingId = rows[0].id;
  assert.equal(Number(rows[0].gross_amount_usd), 90, '2 x 45.00');

  const entry = await db.query('select * from commission_entry where booking_id = $1', [rows[0].id]);
  assert.equal(Number(entry.rows[0].commission_amount_usd), 10.8, '12% of 90.00');
  assert.equal(Number(entry.rows[0].net_to_supplier_usd), 79.2);
  assert.equal(entry.rows[0].status, 'owed');

  const drop = await db.query('select seats_available from capacity_drop where id = $1', [ids.drop]);
  assert.equal(drop.rows[0].seats_available, 1);
});

await step('a second accept of the same request is refused', async () => {
  await setUser(ids.supplierUser);
  await assert.rejects(
    () => db.query(`select public.accept_booking_request($1)`, [requestId]),
    /already accepted/,
  );
});

await step('audit trail recorded the confirmation', async () => {
  const { rows } = await db.query(
    `select action from audit_log where entity_type = 'booking' and action = 'booking.confirmed'`,
  );
  assert.ok(rows.length >= 1);
});

await step('commission status: disputed then paid, amounts untouched, ledger rejects direct edit', async () => {
  const entry = await db.query('select id from commission_entry where booking_id = $1', [bookingId]);
  assert.equal(entry.rowCount, 1, 'one ledger row for this booking');
  await setUser(ids.sellerUser);
  const disputed = await db.query(`select x.* from public.set_commission_status($1, 'disputed', 'smoke') x`, [
    entry.rows[0].id,
  ]);
  assert.equal(disputed.rows[0].status, 'disputed');

  await setUser(ids.supplierUser);
  const paid = await db.query(`select x.* from public.set_commission_status($1, 'paid', null) x`, [
    entry.rows[0].id,
  ]);
  assert.equal(paid.rows[0].status, 'paid');

  await assert.rejects(
    () => db.query('update commission_entry set commission_amount_usd = 0 where id = $1', [entry.rows[0].id]),
    /immutable/,
  );
});

await step('audit log is append-only', async () => {
  await assert.rejects(() => db.query('delete from audit_log where id = 1'), /append-only/);
});

await step('last seat: a second request for the same seat is refused', async () => {
  const drop = 'cc000000-0000-4000-8000-000000000003';
  await db.exec(`
    insert into capacity_drop (id, product_id, supplier_org_id, service_date, service_time,
                               seats_total, commission_pct, expires_at)
    values ('${drop}', '${ids.product}', '${ids.supplierOrg}', current_date + 2, '10:00',
            1, 12.00, now() + interval '8 hours');
  `);

  await setUser(ids.sellerUser);
  const a = await db.query(`select x.* from public.create_booking_request($1, 'Guest A', '+263000000000', 1, null) x`, [drop]);
  const b = await db.query(`select x.* from public.create_booking_request($1, 'Guest B', '+263000000000', 1, null) x`, [drop]);

  await setUser(ids.supplierUser);
  await db.query('select x.* from public.accept_booking_request($1) x', [a.rows[0].id]);
  await assert.rejects(
    () => db.query('select x.* from public.accept_booking_request($1) x', [b.rows[0].id]),
    /insufficient seats/,
  );

  const seats = await db.query('select seats_available from capacity_drop where id = $1', [drop]);
  assert.equal(seats.rows[0].seats_available, 0, 'seats cannot go negative');
  const bookings = await db.query('select count(*)::int as n from booking where drop_id = $1', [drop]);
  assert.equal(bookings.rows[0].n, 1, 'exactly one booking for the last seat');
});

await db.close();

if (failures.length) {
  console.error(`\n${failures.length} smoke check(s) failed`);
  process.exit(1);
}
console.log('\nall smoke checks passed');
