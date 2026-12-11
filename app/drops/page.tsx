import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { StatusChip } from '@/components/status-chip';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { percent } from '@/lib/format';
import { closeDropAction } from '@/lib/actions/drops';

export const metadata: Metadata = { title: 'Capacity drops' };
export const dynamic = 'force-dynamic';

type DropRow = {
  id: string;
  service_date: string;
  service_time: string;
  seats_total: number;
  seats_available: number;
  commission_pct: number;
  expires_at: string;
  status: string;
  note: string | null;
  product: { name: string } | null;
};

function fmtDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function fmtTime(value: string): string {
  return value.slice(0, 5);
}

export default async function DropsPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'supplier') redirect('/dashboard');

  const verified = viewer.org.status === 'verified';

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('capacity_drop')
    .select(
      'id, service_date, service_time, seats_total, seats_available, commission_pct, expires_at, status, note, product:product(name)',
    )
    .eq('supplier_org_id', viewer.org.id)
    .order('service_date', { ascending: true });

  const drops = (data ?? []) as unknown as DropRow[];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            Supplier
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">Capacity drops</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            A drop is one dated instance of a product. Pending requests land in Step 4.
          </p>
        </div>
        {verified ? (
          <Link href="/drops/new" className="btn-primary w-auto shrink-0 px-4">
            New drop
          </Link>
        ) : null}
      </div>

      {!verified ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
          Your organisation is awaiting verification. An administrator must verify you before
          you can post drops.
        </p>
      ) : null}

      {drops.length === 0 ? (
        <div className="card text-sm text-navy-600">
          No drops yet.
          {verified ? (
            <>
              {' '}
              <Link href="/drops/new" className="font-medium text-emerald-700 underline">
                Publish your first drop
              </Link>
              .
            </>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {drops.map((d) => {
            const sold = d.seats_total - d.seats_available;
            const expired = new Date(d.expires_at) <= new Date();
            return (
              <li key={d.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold break-words text-navy-950">
                      {d.product?.name ?? 'Product'}
                    </h2>
                    <p className="mt-0.5 text-sm text-navy-600">
                      {fmtDate(d.service_date)} at {fmtTime(d.service_time)} · expires{' '}
                      {new Intl.DateTimeFormat('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(d.expires_at))}
                    </p>
                  </div>
                  <StatusChip status={expired && d.status === 'open' ? 'expired' : d.status} />
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-navy-600">Seats</dt>
                    <dd className="font-medium text-navy-950">
                      {d.seats_available} free of {d.seats_total}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Sold</dt>
                    <dd className="font-medium text-navy-950">{sold}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Commission</dt>
                    <dd className="font-medium text-navy-950">{percent(d.commission_pct)}</dd>
                  </div>
                </dl>

                {d.note ? (
                  <p className="mt-2 text-xs leading-relaxed text-navy-600">{d.note}</p>
                ) : null}

                {d.status === 'open' ? (
                  <form action={closeDropAction} className="mt-3">
                    <input type="hidden" name="id" value={d.id} />
                    <button type="submit" className="btn-secondary">
                      Close drop
                    </button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load drops: {error.message}
        </p>
      ) : null}
    </div>
  );
}
