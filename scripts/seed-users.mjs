#!/usr/bin/env node
// Creates the FAKE demo accounts that sign in to the seeded organisations.
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server-side only).
// Every account is fake; passwords are printed once so the demo can be driven.
// Usage: node scripts/seed-users.mjs
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { loadEnvFile } from './lib/load-env.mjs';

const root = process.cwd();

loadEnvFile(path.join(root, '.env'));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in .env.\n' +
      'The service role key is used here only; the app never reads it.',
  );
  process.exit(1);
}

const PASSWORD = 'ZambeziDemo!2026r9';

const ACCOUNTS = [
  {
    email: 'supplier.sunset@demo.example.invalid',
    fullName: 'FAKE — Demo Supplier One',
    role: 'supplier',
    orgId: '11111111-1111-4111-8111-000000000001',
  },
  {
    email: 'supplier.rafting@demo.example.invalid',
    fullName: 'FAKE — Demo Supplier Two',
    role: 'supplier',
    orgId: '22222222-2222-4222-8222-000000000002',
  },
  {
    email: 'seller.ilala@demo.example.invalid',
    fullName: 'FAKE — Demo Seller One',
    role: 'seller',
    orgId: '33333333-3333-4333-8333-000000000003',
  },
  {
    email: 'seller.traveldesk@demo.example.invalid',
    fullName: 'FAKE — Demo Seller Two',
    role: 'seller',
    orgId: '44444444-4444-4444-8444-000000000004',
  },
  {
    email: 'admin@demo.example.invalid',
    fullName: 'FAKE — Platform Admin',
    role: 'admin',
    orgId: '99999999-9999-4999-8999-000000000001',
  },
];

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

async function findUserIdByEmail(email) {
  // Small user base in a demo: one page is enough.
  const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) throw error;
  return data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id ?? null;
}

async function main() {
  console.log('Creating FAKE demo accounts (seeded organisations must exist: run db:seed first)\n');

  for (const account of ACCOUNTS) {
    let userId = await findUserIdByEmail(account.email);
    let created = false;

    if (!userId) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: account.email,
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: account.fullName, demo: true },
      });
      if (error) {
        console.error(`FAIL ${account.email}: ${error.message}`);
        continue;
      }
      userId = data.user?.id ?? null;
      created = true;
    }

    if (!userId) {
      console.error(`FAIL ${account.email}: no user id returned`);
      continue;
    }

    const { error: linkError } = await supabase.from('app_user').upsert(
      {
        id: userId,
        org_id: account.orgId,
        role: account.role,
        full_name: account.fullName,
        email: account.email,
        is_seed_demo: true,
      },
      { onConflict: 'id' },
    );

    if (linkError) {
      console.error(`FAIL ${account.email}: ${linkError.message}`);
      continue;
    }

    console.log(`${created ? 'created' : 'exists '} ${account.role.padEnd(8)} ${account.email}`);
  }

  console.log(`\nPassword for every demo account: ${PASSWORD}`);
  console.log('These accounts are fake and live only in the demo database.');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
