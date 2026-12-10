#!/usr/bin/env node
// Offline smoke check: applies every migration and the seed to an in-process
// Postgres (PGlite) so syntax and reference errors surface before touching a
// real database. PGlite is not Supabase — RLS/role behaviour and concurrency
// are covered by tests/db.test.mjs against DATABASE_URL.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const root = process.cwd();
const db = new PGlite();

let failed = false;

for (const file of readdirSync(path.join(root, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  const sql = readFileSync(path.join(root, 'supabase', 'migrations', file), 'utf8');
  try {
    await db.exec(sql);
    console.log(`ok     ${file}`);
  } catch (err) {
    failed = true;
    console.error(`FAIL   ${file}\n       ${err.message}`);
    break;
  }
}

if (!failed) {
  try {
    await db.exec(readFileSync(path.join(root, 'supabase', 'seed.sql'), 'utf8'));
    console.log('ok     supabase/seed.sql');
  } catch (err) {
    failed = true;
    console.error(`FAIL   supabase/seed.sql\n       ${err.message}`);
  }
}

await db.close();
process.exit(failed ? 1 : 0);
