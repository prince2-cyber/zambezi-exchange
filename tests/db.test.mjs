// Step 8 tests (written in Step 1 so the schema is proven as it lands).
// Run with: npm run db:test      (needs DATABASE_URL and migrations applied)
//
// Covers: overbooking race, cross-tenant reads, write-path permissions,
// ledger maths, audit trail. Everything is created under "TEST —" names; the
// suite is re-runnable and does not touch seeded FAKE rows.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { loadEnvFile } from '../scripts/lib/load-env.mjs';

loadEnvFile(path.join(process.cwd(), '.env'));

const url = process.env.DATABASE_URL;
const isLocal = /localhost|127\.0\.0\.1/.test(url || '');
const config = { connectionString: url, ssl: isLocal ? undefined : { rejectUnauthorized: false } };

const ids = {
  org: {
    supA: randomUUID(),
    supB: randomUUID(),
    sellerA: randomUUID(),
    sellerB: randomUUID(),
    platform: randomUUID(),
    unverified: randomUUID(),
    sellerPending: randomUUID(),
  },
  user: {
    supA: randomUUID(),
    supB: randomUUID(),
    sellerA: randomUUID(),
    sellerB: randomUUID(),
    admin: randomUUID(),
    unverified: randomUUID(),
    sellerPending: randomUUID(),
  },
  product: { supA: randomUUID(), supB: randomUUID(), unverified: randomUUID() },
};

const clients = [];
let admin;

async function connect() {
  const c = new Client(config);
  await c.connect();
  clients.push(c);
  return c;
}

// A connection that behaves like a signed-in PostgREST request for this user.
async function asUser(userId) {
  const c = await connect();
  await c.query('set role authenticated');
  await c.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: userId, role: 'authenticated' }),
  ]);
  return c;
}

async function expectReject(promise, pattern) {
  try {
    await promise;
  } catch (err) {
    assert.match(err.message, pattern, `unexpected error: ${err.message}`);
    return err;
  }
  assert.fail(`expected rejection matching ${pattern}, but the statement succeeded`);
}

before(async () => {
  if (!url) throw new Error('DATABASE_URL is not set; cannot run database tests');
  admin = await connect();

  // app_user.id references auth.users on Supabase, so create the auth rows first.
  const hasAuthUsers = await admin.query(`select to_regclass('auth.users') as t`);
  if (hasAuthUsers.rows[0].t) {
    for (const [role, userId] of Object.entries(ids.user)) {
      await admin.query(
        `insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`,
        [userId, `test-${role}-${userId.slice(0, 8)}@example.invalid`],
      );
    }
  }

  const orgs = [
    ['org', 'supA', 'TEST — Supplier A', 'supplier', 'verified'],
    ['org', 'supB', 'TEST — Supplier B', 'supplier', 'verified'],
    ['org', 'sellerA', 'TEST — Seller A', 'seller', 'verified'],
    ['org', 'sellerB', 'TEST — Seller B', 'seller', 'verified'],
    ['org', 'platform', 'TEST — Platform', 'platform', 'verified'],
    ['org', 'unverified', 'TEST — Unverified Supplier', 'supplier', 'pending'],
    ['org', 'sellerPending', 'TEST — Pending Seller', 'seller', 'pending'],
  ];
  for (const [group, key, name, kind, status] of orgs) {
    await admin.query(
      `insert into organisation (id, name, kind, status, city, contact_email, is_seed_demo, verified_at)
       values ($1, $2, $3, $4, 'Victoria Falls', $5, false, $6)
       on conflict (id) do nothing`,
      [
        ids[group][key],
        name,
        kind,
        status,
        `test-${key}@example.invalid`,
        status === 'verified' ? new Date() : null,
      ],
    );
  }

  const users = [
    ['supA', 'Supplier A Owner', 'supplier', 'org', 'supA'],
    ['supB', 'Supplier B Owner', 'supplier', 'org', 'supB'],
    ['sellerA', 'Seller A Owner', 'seller', 'org', 'sellerA'],
    ['sellerB', 'Seller B Owner', 'seller', 'org', 'sellerB'],
    ['admin', 'Platform Admin', 'admin', 'org', 'platform'],
    ['unverified', 'Pending Owner', 'supplier', 'org', 'unverified'],
    ['sellerPending', 'Pending Seller Owner', 'seller', 'org', 'sellerPending'],
  ];
  for (const [key, name, role, group, orgKey] of users) {
    await admin.query(
      `insert into app_user (id, org_id, role, full_name, email)
       values ($1, $2, $3, $4, $5) on conflict (id) do nothing`,
      [ids.user[key], ids[group][orgKey], role, name, `test-${key}@example.invalid`],
    );
  }

  for (const key of ['supA', 'supB', 'unverified']) {
    await admin.query(
      `insert into product (id, supplier_org_id, name, price_usd, default_capacity, default_commission_pct)
       values ($1, $2, $3, 45.00, 10, 12.00) on conflict (id) do nothing`,
      [ids.product[key], ids.org[key], `TEST — Product ${key}`],
    );
  }
});

after(async () => {
  // The suite runs against the shared demo database, so remove what it created.
  // Audit rows are append-only and stay; they are admin-only.
  if (admin) {
    const orgIds = Object.values(ids.org);
    const clean = [
      `delete from commission_entry where supplier_org_id = any($1::uuid[]) or seller_org_id = any($1::uuid[])`,
      `delete from booking where supplier_org_id = any($1::uuid[]) or seller_org_id = any($1::uuid[])`,
      `delete from booking_request where seller_org_id = any($1::uuid[])
         or drop_id in (select id from capacity_drop where supplier_org_id = any($1::uuid[]))`,
      `delete from capacity_drop where supplier_org_id = any($1::uuid[])`,
      `delete from notification where org_id = any($1::uuid[])`,
      `delete from product where supplier_org_id = any($1::uuid[])`,
      `delete from app_user where org_id = any($1::uuid[])`,
      `delete from organisation where id = any($1::uuid[])`,
    ];
    for (const sql of clean) {
      await admin.query(sql, [orgIds]).catch((e) => console.error('[cleanup]', e.message));
    }
  }

  for (const c of clients) {
    await c.end().catch(() => {});
  }
});

async function makeDrop({ supplier = 'supA', seats = 10, expiresInHours = 6 } = {}) {
  const dropId = randomUUID();
  await admin.query(
    `insert into capacity_drop
       (id, product_id, supplier_org_id, service_date, service_time, seats_total,
        commission_pct, expires_at, status, note)
     values ($1, $2, $3, current_date + 1, '16:30', $4, 12.00, now() + ($5 || ' hours')::interval, 'open', 'TEST drop')`,
    [dropId, ids.product[supplier], ids.org[supplier], seats, String(expiresInHours)],
  );
  return dropId;
}

async function seatsLeft(dropId) {
  const { rows } = await admin.query('select seats_available from capacity_drop where id = $1', [
    dropId,
  ]);
  return rows[0].seats_available;
}

async function requestAs(userKey, dropId, pax = 1) {
  const c = await asUser(ids.user[userKey]);
  const { rows } = await c.query(
    `select x.* from public.create_booking_request($1, $2, $3, $4, null) x`,
    [dropId, 'TEST Guest', '+263000000000', pax],
  );
  return rows[0];
}

test('a supplier can confirm a booking and the ledger maths is correct', async () => {
  const dropId = await makeDrop({ seats: 4 });
  const req = await requestAs('sellerA', dropId, 2);

  const supplier = await asUser(ids.user.supA);
  const { rows } = await supplier.query(
    `select x.* from public.accept_booking_request($1) x`,
    [req.id],
  );
  const booking = rows[0];

  assert.equal(booking.supplier_org_id, ids.org.supA);
  assert.equal(booking.seller_org_id, ids.org.sellerA);
  assert.equal(Number(booking.gross_amount_usd), 90);

  const entry = await admin.query(
    'select * from commission_entry where booking_id = $1',
    [booking.id],
  );
  assert.equal(entry.rowCount, 1);
  assert.equal(Number(entry.rows[0].gross_amount_usd), 90);
  assert.equal(Number(entry.rows[0].commission_amount_usd), 10.8);
  assert.equal(Number(entry.rows[0].net_to_supplier_usd), 79.2);
  assert.equal(entry.rows[0].status, 'owed');

  const seats = await admin.query(
    'select seats_available from capacity_drop where id = $1',
    [dropId],
  );
  assert.equal(seats.rows[0].seats_available, 2);

  const audit = await admin.query(
    `select action from audit_log
      where entity_type = 'booking' and entity_id = $1 and action = 'booking.confirmed'`,
    [booking.id],
  );
  assert.equal(audit.rowCount, 1);
});

test('overbooking race: two accepts for the last seat produce exactly one booking', async () => {
  const dropId = await makeDrop({ seats: 1 });
  const reqA = await requestAs('sellerA', dropId, 1);
  const reqB = await requestAs('sellerB', dropId, 1);

  const c1 = await asUser(ids.user.supA);
  const c2 = await asUser(ids.user.supA);

  const results = await Promise.allSettled([
    c1.query('select public.accept_booking_request($1)', [reqA.id]),
    c2.query('select public.accept_booking_request($1)', [reqB.id]),
  ]);

  const ok = results.filter((r) => r.status === 'fulfilled');
  const failed = results.filter((r) => r.status === 'rejected');
  assert.equal(ok.length, 1, 'exactly one accept should succeed');
  assert.equal(failed.length, 1, 'exactly one accept should be rejected');
  assert.match(failed[0].reason.message, /insufficient seats/);

  const bookings = await admin.query('select id from booking where drop_id = $1', [dropId]);
  assert.equal(bookings.rowCount, 1, 'no double booking');

  const entries = await admin.query(
    `select e.id from commission_entry e join booking b on b.id = e.booking_id where b.drop_id = $1`,
    [dropId],
  );
  assert.equal(entries.rowCount, 1, 'one ledger row per booking');

  const drop = await admin.query('select seats_available from capacity_drop where id = $1', [dropId]);
  assert.equal(drop.rows[0].seats_available, 0);

  const statuses = await admin.query(
    'select status from booking_request where drop_id = $1 order by status',
    [dropId],
  );
  // Order by the enum, not alphabetically, so sort in JS.
  assert.deepEqual(statuses.rows.map((r) => r.status).sort(), ['accepted', 'pending']);
});

test('permissions: tenants cannot read each other\'s requests, drops or ledger', async () => {
  const dropId = await makeDrop({ seats: 4 });
  const req = await requestAs('sellerA', dropId, 1);

  const sellerB = await asUser(ids.user.sellerB);
  const otherReq = await sellerB.query('select id from booking_request where id = $1', [req.id]);
  assert.equal(otherReq.rowCount, 0);

  const supplierB = await asUser(ids.user.supB);
  const otherDrop = await supplierB.query('select id from capacity_drop where id = $1', [dropId]);
  assert.equal(otherDrop.rowCount, 0);

  const ownDrop = await sellerB.query('select id from capacity_drop where id = $1', [dropId]);
  assert.equal(ownDrop.rowCount, 1, 'an open verified drop is visible to all sellers');

  const platform = await asUser(ids.user.admin);
  const adminDrop = await platform.query('select id from capacity_drop where id = $1', [dropId]);
  assert.equal(adminDrop.rowCount, 1, 'admin sees across tenants');
});

test('permissions: a supplier cannot accept another supplier\'s request', async () => {
  const dropId = await makeDrop({ seats: 4 });
  const req = await requestAs('sellerA', dropId, 1);

  const supplierB = await asUser(ids.user.supB);
  await expectReject(
    supplierB.query('select public.accept_booking_request($1)', [req.id]),
    /belongs to another supplier/,
  );

  const stillOpen = await admin.query(
    'select seats_available from capacity_drop where id = $1',
    [dropId],
  );
  assert.equal(stillOpen.rows[0].seats_available, 4, 'a rejected accept must not consume seats');
});

test('permissions: sellers cannot write bookings, commission rows or deletes directly', async () => {
  const dropId = await makeDrop({ seats: 4 });
  const req = await requestAs('sellerA', dropId, 2);
  const supplier = await asUser(ids.user.supA);
  const accepted = await supplier.query('select x.* from public.accept_booking_request($1) x', [req.id]);
  const booking = accepted.rows[0];

  const seller = await asUser(ids.user.sellerA);

  await expectReject(
    seller.query(
      `insert into booking (request_id, drop_id, product_id, supplier_org_id, seller_org_id,
                            guest_name, guest_contact, pax, unit_price_usd, service_date, service_time)
       values ($1, $2, $3, $4, $5, 'x', 'y', 1, 1, current_date, '10:00')`,
      [randomUUID(), dropId, ids.product.supA, ids.org.supA, ids.org.sellerA],
    ),
    /permission denied/,
  );

  const entry = await admin.query('select id from commission_entry where booking_id = $1', [
    booking.id,
  ]);

  await expectReject(
    seller.query('update commission_entry set status = $1 where id = $2', ['paid', entry.rows[0].id]),
    /permission denied/,
  );

  await expectReject(
    seller.query('update booking_request set status = $1 where id = $2', ['accepted', req.id]),
    /permission denied/,
  );

  await expectReject(
    admin.query('delete from audit_log where id = (select min(id) from audit_log)'),
    /append-only/,
  );
});

test('permissions: a seller cannot request from an unverified supplier, and cannot self-verify', async () => {
  const dropId = randomUUID();
  await admin.query(
    `insert into product (id, supplier_org_id, name, price_usd, default_capacity, default_commission_pct)
     values ($1, $2, 'TEST — Pending product', 20.00, 4, 10.00)`,
    [randomUUID(), ids.org.unverified],
  );
  await admin.query(
    `insert into capacity_drop (id, product_id, supplier_org_id, service_date, service_time,
       seats_total, commission_pct, expires_at)
     select $1, p.id, $2, current_date + 1, '09:00', 4, 10.00, now() + interval '5 hours'
       from product p where p.supplier_org_id = $2 limit 1`,
    [dropId, ids.org.unverified],
  );

  const seller = await asUser(ids.user.sellerA);
  const visible = await seller.query('select id from capacity_drop where id = $1', [dropId]);
  assert.equal(visible.rowCount, 0, 'unverified supplier drops are hidden');

  await expectReject(
    seller.query('select public.create_booking_request($1, $2, $3, $4, null)', [
      dropId,
      'TEST Guest',
      '+263000000000',
      1,
    ]),
    /not found|not verified/,
  );

  await expectReject(
    seller.query(`update organisation set status = 'verified' where id = $1`, [ids.org.sellerA]),
    /permission denied|only an admin can verify/,
  );
});

test('commission status: either party can record paid or disputed, ledger amounts stay fixed', async () => {
  const dropId = await makeDrop({ supplier: 'supB', seats: 4 });
  const req = await requestAs('sellerB', dropId, 1);
  const supplier = await asUser(ids.user.supB);
  const accepted = await supplier.query('select x.* from public.accept_booking_request($1) x', [req.id]);
  const booking = accepted.rows[0];

  const entry = await admin.query('select * from commission_entry where booking_id = $1', [
    booking.id,
  ]);
  const entryId = entry.rows[0].id;

  const seller = await asUser(ids.user.sellerB);
  const disputed = await seller.query(
    `select x.* from public.set_commission_status($1, 'disputed', 'TEST — queried commission') x`,
    [entryId],
  );
  assert.equal(disputed.rows[0].status, 'disputed');

  const paid = await supplier.query(
    `select x.* from public.set_commission_status($1, 'paid', null) x`,
    [entryId],
  );
  assert.equal(paid.rows[0].status, 'paid');
  assert.ok(paid.rows[0].paid_at);

  const amounts = await admin.query(
    'select gross_amount_usd, commission_amount_usd from commission_entry where id = $1',
    [entryId],
  );
  assert.equal(Number(amounts.rows[0].gross_amount_usd), 45);
  assert.equal(Number(amounts.rows[0].commission_amount_usd), 5.4);
});

// ---------------------------------------------------------------- Steps 5–7
test('declining a request takes nothing and tells the seller', async () => {
  const dropId = await makeDrop({ seats: 2 });
  const req = await requestAs('sellerA', dropId, 2);
  const supplier = await asUser(ids.user.supA);

  const { rows } = await supplier.query(
    `select x.* from public.decline_booking_request($1, $2) x`,
    [req.id, 'TEST — full that day'],
  );
  assert.equal(rows[0].status, 'declined');
  assert.equal(rows[0].decline_reason, 'TEST — full that day');
  assert.equal(await seatsLeft(dropId), 2, 'a decline takes no seats');

  const bookings = await admin.query('select id from booking where drop_id = $1', [dropId]);
  assert.equal(bookings.rowCount, 0, 'a decline creates no booking');

  const note = await admin.query(
    `select kind from notification where org_id = $1 and entity_id = $2`,
    [ids.org.sellerA, req.id],
  );
  assert.deepEqual(note.rows.map((r) => r.kind), ['request.declined']);

  await expectReject(
    supplier.query('select public.accept_booking_request($1)', [req.id]),
    /already declined/,
  );
});

test('a confirmed booking cannot be confirmed twice and notifies the seller', async () => {
  const dropId = await makeDrop({ seats: 3 });
  const req = await requestAs('sellerB', dropId, 2);
  const supplier = await asUser(ids.user.supA);

  await supplier.query('select public.accept_booking_request($1)', [req.id]);
  await expectReject(
    supplier.query('select public.accept_booking_request($1)', [req.id]),
    /already accepted/,
  );
  assert.equal(await seatsLeft(dropId), 1, 'seats are taken exactly once');

  const note = await admin.query(
    `select kind from notification where org_id = $1 and entity_id = $2`,
    [ids.org.sellerB, req.id],
  );
  assert.ok(note.rows.some((r) => r.kind === 'request.accepted'));
});

test('a booked product stays readable after the drop is full', async () => {
  const dropId = await makeDrop({ seats: 1 });
  const req = await requestAs('sellerA', dropId, 1);
  const supplier = await asUser(ids.user.supA);
  const accepted = await supplier.query(
    'select x.* from public.accept_booking_request($1) x',
    [req.id],
  );

  const seller = await asUser(ids.user.sellerA);
  const { rows } = await seller.query('select name from product where id = $1', [
    accepted.rows[0].product_id,
  ]);
  assert.equal(rows.length, 1, 'the seller can still read the product they booked');
});

test('notifications are tenant-scoped and marking read stops at the organisation', async () => {
  const dropId = await makeDrop({ seats: 2 });
  const req = await requestAs('sellerA', dropId, 1);

  const supplier = await asUser(ids.user.supA);
  const own = await supplier.query('select id from notification where entity_id = $1', [req.id]);
  assert.equal(own.rowCount, 1, 'the supplier is told about the new request');

  const sellerB = await asUser(ids.user.sellerB);
  const other = await sellerB.query('select id from notification where entity_id = $1', [req.id]);
  assert.equal(other.rowCount, 0, 'another organisation sees nothing');

  const marked = await supplier.query('select public.mark_notifications_read() as n');
  assert.ok(marked.rows[0].n >= 1);

  const supplierUnread = await admin.query(
    'select count(*)::int as n from notification where org_id = $1 and read_at is null',
    [ids.org.supA],
  );
  assert.equal(supplierUnread.rows[0].n, 0);

  const sellerUnread = await admin.query(
    'select count(*)::int as n from notification where org_id = $1 and read_at is null',
    [ids.org.sellerA],
  );
  assert.ok(sellerUnread.rows[0].n >= 1, 'another organisation keeps its unread rows');
});

test('commission entries are readable by the two parties and nobody else', async () => {
  const dropId = await makeDrop({ supplier: 'supB', seats: 2 });
  const req = await requestAs('sellerB', dropId, 1);
  const supplier = await asUser(ids.user.supB);
  const accepted = await supplier.query(
    'select x.* from public.accept_booking_request($1) x',
    [req.id],
  );

  const entry = await admin.query('select id from commission_entry where booking_id = $1', [
    accepted.rows[0].id,
  ]);
  const entryId = entry.rows[0].id;

  const seller = await asUser(ids.user.sellerB);
  const mine = await seller.query('select id from commission_entry where id = $1', [entryId]);
  assert.equal(mine.rowCount, 1);

  const supplierOwn = await supplier.query('select id from commission_entry where id = $1', [entryId]);
  assert.equal(supplierOwn.rowCount, 1);

  const outsider = await asUser(ids.user.sellerA);
  const notMine = await outsider.query('select id from commission_entry where id = $1', [entryId]);
  assert.equal(notMine.rowCount, 0);
});

// ---------------------------------------------------------------- Step 4
test('a seller can read a live drop with its product and supplier names', async () => {
  const dropId = await makeDrop({ seats: 3 });
  const seller = await asUser(ids.user.sellerA);

  const { rows } = await seller.query(
    `select d.id, p.name as product_name, p.price_usd, o.name as supplier_name
       from capacity_drop d
       join product p on p.id = d.product_id
       join organisation o on o.id = d.supplier_org_id
      where d.id = $1`,
    [dropId],
  );
  assert.equal(rows.length, 1, 'the drop is visible to a verified seller');
  assert.equal(rows[0].product_name, 'TEST — Product supA');
  assert.equal(rows[0].supplier_name, 'TEST — Supplier A');
});

test('a seller cannot read a pending organisation or another tenant\'s profile', async () => {
  const seller = await asUser(ids.user.sellerA);
  const { rows } = await seller.query('select id from organisation where id = $1', [
    ids.org.sellerPending,
  ]);
  assert.equal(rows.length, 0, 'only verified organisations are in the directory');
});

test('a seller can request seats within availability, and cannot exceed it', async () => {
  const dropId = await makeDrop({ seats: 2 });
  const req = await requestAs('sellerA', dropId, 2);
  assert.equal(req.status, 'pending');
  assert.equal(req.seller_org_id, ids.org.sellerA);

  await expectReject(requestAs('sellerA', dropId, 3), /only 2 seat/);
});

test('a pending seller cannot request seats', async () => {
  const dropId = await makeDrop({ seats: 2 });
  await expectReject(requestAs('sellerPending', dropId, 1), /awaiting verification/);
});

test('a seller can withdraw a pending request, and only their own', async () => {
  const dropId = await makeDrop({ seats: 3 });
  const req = await requestAs('sellerA', dropId, 1);

  const sellerB = await asUser(ids.user.sellerB);
  const hidden = await sellerB.query('select id from booking_request where id = $1', [req.id]);
  assert.equal(hidden.rowCount, 0, 'another seller cannot read the request');
  await expectReject(
    sellerB.query('select public.withdraw_booking_request($1)', [req.id]),
    /not found|requesting seller/,
  );

  const sellerA = await asUser(ids.user.sellerA);
  const { rows } = await sellerA.query(
    'select x.* from public.withdraw_booking_request($1) x',
    [req.id],
  );
  assert.equal(rows[0].status, 'withdrawn');
  assert.equal(await seatsLeft(dropId), 3, 'a pending or withdrawn request holds no seats');
});

test('a seller keeps sight of a drop they booked after its seats run out', async () => {
  const dropId = await makeDrop({ seats: 1 });
  const req = await requestAs('sellerA', dropId, 1);
  const supplier = await asUser(ids.user.supA);
  await supplier.query('select public.accept_booking_request($1)', [req.id]);

  const sellerA = await asUser(ids.user.sellerA);
  const mine = await sellerA.query('select id from capacity_drop where id = $1', [dropId]);
  assert.equal(mine.rowCount, 1, 'the seller still sees the drop they requested');

  const sellerB = await asUser(ids.user.sellerB);
  const other = await sellerB.query('select id from capacity_drop where id = $1', [dropId]);
  assert.equal(other.rowCount, 0, 'a full drop is not in the live list for others');
});

// ---------------------------------------------------------------- Step 3
test('a verified supplier can create a product and a drop, and seats start full', async () => {
  const supplier = await asUser(ids.user.supA);

  const product = await supplier.query(
    `insert into product (supplier_org_id, name, description, price_usd, default_capacity,
                          default_commission_pct, is_active, created_by)
     values ($1, 'TEST — Sunset cruise', 'TEST product', 55.00, 12, 15.00, true, $2)
     returning id, is_active`,
    [ids.org.supA, ids.user.supA],
  );
  const productId = product.rows[0].id;
  assert.equal(product.rows[0].is_active, true);

  const drop = await supplier.query(
    `insert into capacity_drop (product_id, supplier_org_id, service_date, service_time,
                                seats_total, commission_pct, expires_at, status, note, created_by)
     values ($1, $2, current_date + 2, '17:00', 6, 15.00, now() + interval '4 hours', 'open', 'TEST drop', $3)
     returning id, seats_total, seats_available, status`,
    [productId, ids.org.supA, ids.user.supA],
  );
  assert.equal(drop.rows[0].status, 'open');
  assert.equal(drop.rows[0].seats_available, drop.rows[0].seats_total);

  const closed = await supplier.query(
    `update capacity_drop set status = 'closed' where id = $1 returning status`,
    [drop.rows[0].id],
  );
  assert.equal(closed.rows[0].status, 'closed');

  const audit = await admin.query(
    `select action from audit_log
      where entity_type = 'capacity_drop' and entity_id = $1 order by id`,
    [drop.rows[0].id],
  );
  assert.ok(audit.rows.length >= 1, 'drop writes are audited');
});

test('the verified gate blocks product and drop inserts for a pending organisation', async () => {
  const pending = await asUser(ids.user.unverified);

  await expectReject(
    pending.query(
      `insert into product (supplier_org_id, name, price_usd, default_capacity,
                            default_commission_pct, created_by)
       values ($1, 'TEST — Pending product', 20.00, 4, 10.00, $2)`,
      [ids.org.unverified, ids.user.unverified],
    ),
    /row-level security/,
  );

  // The product belongs to the pending org (seeded by the admin in before()), so
  // the guard trigger is happy and only the verified gate can reject this.
  await expectReject(
    pending.query(
      `insert into capacity_drop (product_id, supplier_org_id, service_date, service_time,
                                  seats_total, commission_pct, expires_at, created_by)
       values ($1, $2, current_date + 1, '09:00', 4, 10.00, now() + interval '5 hours', $3)`,
      [ids.product.unverified, ids.org.unverified, ids.user.unverified],
    ),
    /row-level security/,
  );

  const rows = await admin.query(
    `select count(*)::int as n from product where created_by = $1`,
    [ids.user.unverified],
  );
  assert.equal(rows.rows[0].n, 0, 'the pending supplier could not create a product');
});

test('a supplier cannot attach a drop to another supplier\'s product', async () => {
  const supplierA = await asUser(ids.user.supA);

  // The guard trigger fires before the RLS check, so accept either message.
  await expectReject(
    supplierA.query(
      `insert into capacity_drop (product_id, supplier_org_id, service_date, service_time,
                                  seats_total, commission_pct, expires_at, created_by)
       values ($1, $2, current_date + 1, '10:00', 2, 10.00, now() + interval '3 hours', $3)`,
      [ids.product.supB, ids.org.supA, ids.user.supA],
    ),
    /row-level security|does not belong to supplier/,
  );

  // A seller cannot write products at all. The guard trigger rejects the seller
  // org before RLS is reached, so accept either message.
  const seller = await asUser(ids.user.sellerA);
  await expectReject(
    seller.query(
      `insert into product (supplier_org_id, name, price_usd, default_capacity,
                            default_commission_pct, created_by)
       values ($1, 'TEST — Seller product', 10.00, 1, 0, $2)`,
      [ids.org.sellerA, ids.user.sellerA],
    ),
    /row-level security|permission denied|must reference a supplier organisation/,
  );
});
