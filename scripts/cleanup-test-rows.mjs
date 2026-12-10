// Removes rows the database tests created in a shared demo database.
// The suite runs against the live Supabase project, so leftover "TEST —"
// organisations, drops and requests would otherwise appear in the seller
// browse list. Audit rows are append-only by design and stay.
//
// Run with: node scripts/cleanup-test-rows.mjs
import { Client } from 'pg';
import path from 'node:path';
import { loadEnvFile } from './lib/load-env.mjs';

loadEnvFile(path.join(process.cwd(), '.env'));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}

const isLocal = /localhost|127\.0\.0\.1/.test(url);
const client = new Client({
  connectionString: url,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

const TEST_ORGS = `select id from public.organisation where name like 'TEST — %'`;

const steps = [
  `delete from public.notification where org_id in (${TEST_ORGS})`,
  `delete from public.commission_entry
     where supplier_org_id in (${TEST_ORGS}) or seller_org_id in (${TEST_ORGS})`,
  `delete from public.booking
     where supplier_org_id in (${TEST_ORGS}) or seller_org_id in (${TEST_ORGS})`,
  `delete from public.booking_request
     where seller_org_id in (${TEST_ORGS})
        or drop_id in (select id from public.capacity_drop where supplier_org_id in (${TEST_ORGS}))`,
  `delete from public.capacity_drop where supplier_org_id in (${TEST_ORGS})`,
  `delete from public.product where supplier_org_id in (${TEST_ORGS})`,
  `delete from public.app_user where org_id in (${TEST_ORGS})`,
  `delete from public.organisation where name like 'TEST — %'`,
];

await client.connect();
try {
  await client.query('begin');
  for (const sql of steps) {
    const result = await client.query(sql);
    console.log(`deleted ${result.rowCount} row(s): ${sql.split('\n')[0].trim()}`);
  }
  await client.query('commit');
  console.log('test rows removed');
} catch (error) {
  await client.query('rollback').catch(() => {});
  console.error('cleanup failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
