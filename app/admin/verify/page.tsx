import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { StatusChip } from '@/components/status-chip';
import { verifyOrganisationAction } from '@/lib/actions/org';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Verify organisations' };
export const dynamic = 'force-dynamic';

type OrgRow = {
  id: string;
  name: string;
  kind: string;
  status: string;
  city: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  created_at: string;
  is_seed_demo: boolean;
  verified_at: string | null;
};

const KIND_LABEL: Record<string, string> = {
  supplier: 'Supplier',
  seller: 'Hotel / agent',
  platform: 'Platform',
};

function shortDate(value: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string; error?: string }>;
}) {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer();
  if (!viewer) redirect('/login');
  if (viewer.role !== 'admin') redirect('/dashboard');

  const { verified, error } = await searchParams;
  const supabase = await createClient();

  const { data, error: queryError } = await supabase
    .from('organisation')
    .select(
      'id, name, kind, status, city, contact_name, contact_email, contact_phone, created_at, is_seed_demo, verified_at',
    )
    .neq('kind', 'platform')
    .order('created_at', { ascending: false });

  const orgs = (data ?? []) as OrgRow[];
  const pending = orgs.filter((org) => org.status === 'pending');
  const settled = orgs.filter((org) => org.status !== 'pending');

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
          Administrator
        </p>
        <h1 className="mt-1 text-xl font-semibold text-navy-950">Verify organisations</h1>
        <p className="mt-1 text-sm leading-relaxed text-navy-600">
          Check the business is real before verifying. A verified supplier&apos;s drops become
          visible to every seller, and its prices and commission rates become the record used in
          the ledger.
        </p>
      </div>

      {verified ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Organisation verified. Its partners can trade now.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {queryError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load organisations: {queryError.message}
        </p>
      ) : null}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-navy-950">
          Waiting for review ({pending.length})
        </h2>

        {pending.length === 0 ? (
          <div className="card text-sm text-navy-600">Nothing is waiting. Good.</div>
        ) : (
          <ul className="space-y-3">
            {pending.map((org) => (
              <li key={org.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold break-words text-navy-950">{org.name}</h3>
                    <p className="mt-0.5 text-sm text-navy-600">
                      {KIND_LABEL[org.kind] ?? org.kind} · {org.city}
                    </p>
                  </div>
                  <StatusChip status={org.status} />
                </div>

                <dl className="mt-3 grid gap-1 text-sm text-navy-700">
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-navy-600">Contact</dt>
                    <dd className="min-w-0 break-words">{org.contact_name ?? '—'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-navy-600">Email</dt>
                    <dd className="min-w-0 break-words">{org.contact_email ?? '—'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-navy-600">Phone</dt>
                    <dd className="min-w-0 break-words">{org.contact_phone ?? '—'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-navy-600">Signed up</dt>
                    <dd>{shortDate(org.created_at)}</dd>
                  </div>
                </dl>

                <form action={verifyOrganisationAction} className="mt-4">
                  <input type="hidden" name="orgId" value={org.id} />
                  <button type="submit" className="btn-primary sm:w-auto sm:px-5">
                    Verify {org.name}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-navy-950">Verified and suspended</h2>
        {settled.length === 0 ? (
          <div className="card text-sm text-navy-600">No organisations here yet.</div>
        ) : (
          <ul className="divide-y divide-silver-200 overflow-hidden rounded-xl border border-silver-200 bg-white">
            {settled.map((org) => (
              <li key={org.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-navy-950">{org.name}</p>
                  <p className="text-xs text-navy-600">
                    {KIND_LABEL[org.kind] ?? org.kind} · verified {shortDate(org.verified_at)}
                  </p>
                </div>
                <StatusChip status={org.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {orgs.some((org) => org.is_seed_demo) ? (
        <p className="text-xs leading-relaxed text-navy-600">
          Records marked DEMO are seeded fake organisations. Verifying them changes nothing real.
        </p>
      ) : null}
    </div>
  );
}
