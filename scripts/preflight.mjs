#!/usr/bin/env node
// Preflight: check .env and the database before running migrations, so a bad
// value is one clear line now instead of a half-applied migration later.
//
//   node scripts/preflight.mjs [--env path/to/.env]
//
// Exit 0 = safe to migrate. Exit 1 = at least one problem; fix and rerun.
// Secret values are never printed; only key names, lengths and shapes.
import path from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { Client } from 'pg';
import { loadEnvFile } from './lib/load-env.mjs';

const REQUIRED = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  // DATABASE_URL is checked separately below (with the SQL Editor fallback).
];

const problems = [];
const warnings = [];
const root = process.cwd();

function ok(message) {
  console.log(`  ok  ${message}`);
}

function info(message) {
  console.log(`  --  ${message}`);
}

function warn(message) {
  warnings.push(message);
  console.log(`  !   ${message}`);
}

function problem(message) {
  problems.push(message);
  console.log(`  x   ${message}`);
}

function oneLine(message) {
  return String(message).replace(/\s+/g, ' ').trim();
}

function looksLikeJwt(value) {
  return /^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/.test(value);
}

function looksLikeSupabaseKey(value) {
  // Legacy JWT keys and the newer publishable/secret key format.
  return looksLikeJwt(value) || /^sb_(publishable|secret)_[A-Za-z0-9_-]{8,}$/.test(value);
}

function checkSupabaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    problem('NEXT_PUBLIC_SUPABASE_URL is not a valid URL (expected https://<ref>.supabase.co)');
    return null;
  }

  if (url.protocol !== 'https:') {
    problem(`NEXT_PUBLIC_SUPABASE_URL must use https, got ${url.protocol.replace(':', '')}`);
  } else if (!/\.supabase\.co$/i.test(url.hostname)) {
    warn(
      `NEXT_PUBLIC_SUPABASE_URL host is ${url.hostname}, not *.supabase.co ` +
        '(fine for a custom domain or self-hosted project)',
    );
  }

  if (url.pathname !== '/' || url.search || url.hash) {
    warn('NEXT_PUBLIC_SUPABASE_URL should be the bare project URL, with no path or query');
  }

  if (problems.length === 0) {
    ok(`NEXT_PUBLIC_SUPABASE_URL is ${url.origin}`);
  }

  return url;
}

function checkKey(name, value) {
  if (!looksLikeSupabaseKey(value)) {
    problem(
      `${name} does not look like a Supabase key (expected a JWT or sb_publishable_/sb_secret_ value)`,
    );
    return;
  }
  ok(`${name} has a Supabase key shape (${value.length} characters)`);
}

async function checkDatabase(connectionString) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    problem('DATABASE_URL is not a valid URL (expected postgresql://user:password@host:5432/db)');
    return;
  }

  if (!/^postgres(ql)?:$/.test(parsed.protocol)) {
    problem(`DATABASE_URL must start with postgresql://, got ${parsed.protocol}//`);
    return;
  }

  if (!parsed.hostname) {
    problem('DATABASE_URL has no host');
    return;
  }

  if (/<password>|\[YOUR-PASSWORD\]|your-password/i.test(connectionString)) {
    problem('DATABASE_URL still contains the placeholder password from the Supabase dashboard');
    return;
  }

  if (parsed.port === '6543') {
    warn(
      'DATABASE_URL uses port 6543 (transaction pooler): the RLS tests switch role per session, ' +
        'so use the session pooler or direct connection on 5432',
    );
  }

  ok(`DATABASE_URL points at ${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`);

  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(parsed.hostname);
  const client = new Client({
    connectionString,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    statement_timeout: 10000,
    query_timeout: 10000,
  });

  try {
    await client.connect();
    const { rows } = await client.query(
      'select version() as version, current_database() as db, current_user as usr',
    );
    const version = /PostgreSQL (\d+\.\d+)/.exec(rows[0].version)?.[1] ?? 'PostgreSQL';
    ok(`database connection works: ${rows[0].db} as ${rows[0].usr} (${version})`);

    await checkSchemaState(client);
  } catch (err) {
    const message = oneLine(err.message || err);
    if (/ENOTFOUND|EAI_AGAIN/.test(message)) {
      problem(`database host not found: ${message} — check the project ref in DATABASE_URL`);
    } else if (/28P01|password authentication failed/i.test(message)) {
      problem('database rejected the password in DATABASE_URL — reset it in Supabase → Database');
    } else if (/ECONNREFUSED/.test(message)) {
      problem(
        `database refused the connection at ${parsed.hostname}:${parsed.port || '5432'} — ` +
          'check the port (5432 expected) and that the project is running',
      );
    } else if (/ETIMEDOUT|timeout/i.test(message)) {
      problem(
        `database did not answer: ${message} — direct connections are IPv6-only on newer Supabase ` +
          'projects; use the Session pooler connection string',
      );
    } else {
      problem(`database connection failed: ${message}`);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

async function checkSchemaState(client) {
  const auth = await client.query(`select to_regclass('auth.users') as t`);
  if (!auth.rows[0].t) {
    warn('no auth.users table in this database: Supabase auth will not work here');
  } else {
    ok('auth schema present (Supabase auth tables found)');
  }

  const tables = await client.query(`
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
  `);

  if (tables.rowCount === 0) {
    info('no tables in public yet: this database is empty, migrations will create them');
    return;
  }

  const migrationTable = await client.query(`select to_regclass('app.schema_migrations') as t`);

  if (!migrationTable.rows[0].t) {
    info('no migration history (app.schema_migrations): migrations have not been applied here');
  } else {
    const applied = await client.query('select filename from app.schema_migrations');
    const appliedSet = new Set(applied.rows.map((r) => r.filename));
    const files = readdirSync(path.join(root, 'supabase', 'migrations'))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const pending = files.filter((f) => !appliedSet.has(f));

    if (pending.length === 0) {
      ok(`migrations: all ${files.length} applied`);
    } else {
      info(`migrations: ${pending.length} pending (${pending.join(', ')}) — run bun run db:migrate`);
    }
  }

  const unprotected = await client.query(`
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  `);

  const names = unprotected.rows.map((r) => r.relname);
  if (names.length > 0) {
    problem(`RLS is disabled on public.${names.join(', ')} — tenant isolation would not hold`);
  } else {
    ok(`RLS enabled on all ${tables.rowCount} public table(s)`);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const envFlag = argv.indexOf('--env');
  const envPath =
    envFlag >= 0 && argv[envFlag + 1]
      ? path.resolve(argv[envFlag + 1])
      : path.join(root, '.env');

  console.log('Zambezi Exchange preflight\n');

  const env = loadEnvFile(envPath);

  if (!env.exists) {
    problem(`no ${path.basename(envPath)} at ${envPath}`);
    console.log('\n  Copy .env.example to .env and fill in the four values, then run again.');
    console.log(`\n1 problem. Fix it, then rerun.`);
    process.exitCode = 1;
    return;
  }

  ok(`.env found at ${env.path} (${env.keys.length} key${env.keys.length === 1 ? '' : 's'})`);

  for (const name of REQUIRED) {
    const value = process.env[name];
    if (!value) {
      problem(`${name} is missing or empty`);
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (url) checkSupabaseUrl(url);

  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (anonKey) checkKey('NEXT_PUBLIC_SUPABASE_ANON_KEY', anonKey);

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey) {
    checkKey('SUPABASE_SERVICE_ROLE_KEY', serviceKey);
    if (anonKey && serviceKey === anonKey) {
      problem('the anon key and the service role key are the same value — they must differ');
    }
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl) {
    await checkDatabase(databaseUrl);
  } else {
    problem('DATABASE_URL is missing or empty (schema can still be applied via the SQL Editor)');
    const bundlePath = path.join(root, 'supabase', 'apply-in-sql-editor.sql');
    if (existsSync(bundlePath)) {
      info(`no connection string: apply the schema in the dashboard instead`);
      info(`  file:  ${bundlePath}`);
      info(`  1. Supabase Dashboard -> SQL Editor -> New query`);
      info(`  2. paste the file above, press Run (expect "Success. No rows returned")`);
    } else {
      info('no connection string and no bundle yet: run `bun run sql:bundle` to generate it');
    }
    info('  3. add DATABASE_URL to .env later to run the RLS test suite (bun run db:test)');
  }

  const summary = [];
  if (problems.length) summary.push(`${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  if (warnings.length) summary.push(`${warnings.length} warning${warnings.length === 1 ? '' : 's'}`);

  console.log('');
  if (problems.length) {
    console.log(`${summary.join(', ')}. Fix these, then rerun.`);
    process.exitCode = 1;
  } else {
    console.log(`preflight passed${warnings.length ? ` (${summary.join(', ')})` : ''}. Safe to run: bun run db:migrate`);
  }
}

main().catch((err) => {
  console.error(`  x   preflight crashed: ${oneLine(err.message || err)}`);
  process.exitCode = 1;
});
