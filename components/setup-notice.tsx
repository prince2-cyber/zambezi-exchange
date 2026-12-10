// The app runs without credentials but cannot authenticate. This card states
// exactly what is missing — it never shows values.
export function SetupNotice() {
  return (
    <div className="card border-navy-800 bg-navy-950 text-silver-200">
      <p className="text-xs font-semibold tracking-[0.16em] text-emerald-400 uppercase">
        Not connected yet
      </p>
      <h2 className="mt-2 text-lg font-semibold text-white">Supabase credentials are missing</h2>
      <p className="mt-2 text-sm text-silver-300">
        Accounts, verification and the demo banner need a Supabase project. Add these to{' '}
        <code className="rounded bg-navy-800 px-1.5 py-0.5 text-emerald-400">.env</code>, then
        restart the dev server:
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-navy-900 p-3 text-xs leading-relaxed text-silver-200">
        {`NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=`}
      </pre>
      <p className="mt-3 text-sm text-silver-300">
        Then check the values, apply the schema and create the FAKE demo accounts:
      </p>
      <pre className="mt-2 overflow-x-auto rounded-lg bg-navy-900 p-3 text-xs leading-relaxed text-silver-200">
        {`bun run preflight
bun run db:migrate && bun run db:seed
bun run seed:users
bun run dev`}
      </pre>
      <p className="mt-3 text-xs text-silver-400">
        The service role key and database URL stay on the server; they are never sent to the
        browser.
      </p>
    </div>
  );
}
