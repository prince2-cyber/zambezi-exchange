#!/usr/bin/env node
// Applies supabase/migrations/*.sql in filename order, then optionally seed.sql.
// Usage: node scripts/migrate.mjs [--seed] [--reset]
// Needs DATABASE_URL (Supabase → Project Settings → Database → session mode, port 5432).
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { loadEnvFile } from './lib/load-env.mjs';

const root = process.cwd();
const args = new Set(process.argv.slice(2));

loadEnvFile(path.join(root, '.env'));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const isLocal = /localhost|127\.0\.0\.1/.test(url);

async function main() {
  const client = new Client({
    connectionString: url,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();

  try {
    if (args.has('--reset')) {
      if (process.env.CONFIRM_RESET !== 'yes') {
        throw new Error('Refusing to reset: set CONFIRM_RESET=yes to drop the public and app schemas.');
      }
      console.log('Dropping public and app schemas…');
      await client.query('drop schema if exists public cascade; drop schema if exists app cascade;');
      await client.query('create schema if not exists public;');
      await client.query(
        'grant usage on schema public to anon, authenticated, service_role;',
      ).catch(() => {});
    }

    await client.query('create schema if not exists app;');
    await client.query(`
      create table if not exists app.schema_migrations (
        filename text primary key,
        applied_at timestamptz not null default now()
      );
    `);

    const dir = path.join(root, 'supabase', 'migrations');
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      const { rowCount } = await client.query(
        'select 1 from app.schema_migrations where filename = $1',
        [file],
      );
      if (rowCount) {
        console.log(`skip   ${file}`);
        continue;
      }
      const sql = readFileSync(path.join(dir, file), 'utf8');
      process.stdout.write(`apply  ${file} … `);
      await client.query(sql);
      await client.query('insert into app.schema_migrations (filename) values ($1)', [file]);
      console.log('ok');
    }

    if (args.has('--seed')) {
      const seed = readFileSync(path.join(root, 'supabase', 'seed.sql'), 'utf8');
      process.stdout.write('seed   supabase/seed.sql … ');
      await client.query(seed);
      console.log('ok');
    }

    console.log('done');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('\n' + (err.message || err));
  process.exit(1);
});
