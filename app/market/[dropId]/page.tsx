import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { RequestForm } from '@/components/request-form';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { percent } from '@/lib/format';

export const metadata: Metadata = { title: 'Request seats' };
export const dynamic = 'force-dynamic';

type DropDetail = {
  id: string;
  service_date: string;
  service_time: string;
  seats_available: number;
  seats_total: number;
  commission_pct: number;
  expires_at: string;
  status: string;
  note: string | null;
  product: { name: string; description: string | null; price_usd: number } | null;
  supplier: { name: string } | null;
};

function fmtDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value));
}

export default async function MarketDropPage({
  params,
}: {
  params: Promise<{ dropId: string }>;
}) {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'seller') redirect('/dashboard');

  const { dropId } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from('capacity_drop')
    .select(
      'id, service_date, service_time, seats_available, seats_total, commission_pct, expires_at, status, note, product:product(name, description, price_usd), supplier:organisation!capacity_drop_supplier_org_id_fkey(name)',
    )
    .eq('id', dropId)
    .maybeSingle();

  const drop = data as unknown as DropDetail | null;
  const verified = viewer.org.status === 'verified';
  const open =
    drop !== null &&
    drop.status === 'open' &&
    new Date(drop.expires_at) > new Date() &&
    drop.seats_available > 0;

  return (
    <div className="space-y-4">
      <div>
        <Link href="/market" className="text-sm text-navy-600 hover:text-navy-900">
          ← Live drops
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-navy-950">
          {drop?.product?.name ?? 'Drop not available'}
        </h1>
      </div>

      {!drop ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          This drop is not open, or it is no longer visible to your organisation.{' '}
          <Link href="/market" className="font-medium text-emerald-700 underline">
            Back to live drops
          </Link>
          .
        </div>
      ) : (
        <>
          <section className="card space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy-900">
                  {drop.supplier?.name ?? 'Supplier'}
                </p>
                <p className="mt-0.5 text-sm text-navy-600">
                  {fmtDate(drop.service_date)} at {drop.service_time.slice(0, 5)}
                </p>
              </div>
              <span className="chip shrink-0 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                {drop.seats_available} of {drop.seats_total} free
              </span>
            </div>

            {drop.product?.description ? (
              <p className="text-sm leading-relaxed text-navy-600">{drop.product.description}</p>
            ) : null}

            <dl className="grid grid-cols-3 gap-2 border-t border-silver-200 pt-3 text-sm">
              <div>
                <dt className="text-xs text-navy-600">Guest price</dt>
                <dd className="font-medium text-navy-950">
                  ${Number(drop.product?.price_usd ?? 0).toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-navy-600">Commission</dt>
                <dd className="font-medium text-navy-950">
                  {percent(drop.commission_pct)}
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
                  }).format(new Date(drop.expires_at))}
                </dd>
              </div>
            </dl>

            {drop.note ? (
              <p className="rounded-lg bg-silver-50 px-3 py-2 text-xs leading-relaxed text-navy-700">
                {drop.note}
              </p>
            ) : null}
          </section>

          {!verified ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
              Your organisation is awaiting verification. An administrator must verify you before
              you can request seats.
            </p>
          ) : !open ? (
            <div className="card text-sm leading-relaxed text-navy-600">
              This drop is closed, expired or full. It cannot take more requests.
            </div>
          ) : (
            <section className="card">
              <h2 className="text-base font-semibold text-navy-950">Request seats</h2>
              <p className="mt-1 mb-4 text-sm leading-relaxed text-navy-600">
                Name the guest. The supplier confirms or declines.
              </p>
              <RequestForm
                dropId={drop.id}
                priceUsd={Number(drop.product?.price_usd ?? 0)}
                commissionPct={Number(drop.commission_pct)}
                seatsAvailable={drop.seats_available}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
