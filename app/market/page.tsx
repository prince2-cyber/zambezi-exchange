import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Live drops' };
export const dynamic = 'force-dynamic';

type MarketDrop = {
  id: string;
  service_date: string;
  service_time: string;
  seats_available: number;
  commission_pct: number;
  expires_at: string;
  note: string | null;
  product: { name: string; price_usd: number } | null;
  supplier: { name: string } | null;
};

function fmtDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function fmtTime(value: string): string {
  return value.slice(0, 5);
}

export default async function MarketPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'seller') redirect('/dashboard');

  const verified = viewer.org.status === 'verified';
  const supabase = await createClient();

  // Zimbabwe is UTC+2 all year; a past service date is not sellable.
  const today = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('capacity_drop')
    .select(
      'id, service_date, service_time, seats_available, commission_pct, expires_at, note, product:product(name, price_usd), supplier:organisation!capacity_drop_supplier_org_id_fkey(name)',
    )
    .eq('status', 'open')
    .gt('seats_available', 0)
    .gt('expires_at', new Date().toISOString())
    .gte('service_date', today)
    .order('service_date', { ascending: true })
    .order('service_time', { ascending: true });

  const drops = (data ?? []) as unknown as MarketDrop[];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            Hotel / agent
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">Live drops</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            Unsold seats released by verified suppliers. Request seats for a named guest.
          </p>
        </div>
        <Link href="/requests" className="btn-secondary shrink-0">
          My requests
        </Link>
      </div>

      {!verified ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
          Your organisation is awaiting verification. An administrator must verify you before you
          can request seats.
        </p>
      ) : null}

      {drops.length === 0 ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          No open drops right now. Suppliers release capacity close to the service date, so check
          again later.
        </div>
      ) : (
        <ul className="space-y-3">
          {drops.map((d) => {
            const price = Number(d.product?.price_usd ?? 0);
            const commission = Math.round(price * Number(d.commission_pct)) / 100;
            return (
              <li key={d.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold break-words text-navy-950">
                      {d.product?.name ?? 'Activity'}
                    </h2>
                    <p className="mt-0.5 text-sm text-navy-600">
                      {d.supplier?.name ?? 'Supplier'} · {fmtDate(d.service_date)} at{' '}
                      {fmtTime(d.service_time)}
                    </p>
                  </div>
                  <span className="chip shrink-0 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                    {d.seats_available} seat{d.seats_available === 1 ? '' : 's'}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-navy-600">Guest price</dt>
                    <dd className="font-medium text-navy-950">${price.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Your commission</dt>
                    <dd className="font-medium text-emerald-700">
                      ${commission.toFixed(2)}/seat
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Requests close</dt>
                    <dd className="font-medium text-navy-950">
                      {new Intl.DateTimeFormat('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(d.expires_at))}
                    </dd>
                  </div>
                </dl>

                {d.note ? (
                  <p className="mt-2 text-xs leading-relaxed text-navy-600">{d.note}</p>
                ) : null}

                <Link
                  href={`/market/${d.id}`}
                  className="btn-primary mt-3"
                  aria-disabled={!verified}
                >
                  Request seats
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load live drops: {error.message}
        </p>
      ) : null}
    </div>
  );
}
