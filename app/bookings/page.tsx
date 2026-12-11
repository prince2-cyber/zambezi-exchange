import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { StatusChip } from '@/components/status-chip';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { percent } from '@/lib/format';

export const metadata: Metadata = { title: 'Bookings' };
export const dynamic = 'force-dynamic';

type BookingRow = {
  id: string;
  guest_name: string;
  pax: number;
  service_date: string;
  service_time: string;
  unit_price_usd: number;
  gross_amount_usd: number;
  status: string;
  confirmed_at: string;
  product: { name: string } | null;
  supplier: { name: string } | null;
  seller: { name: string } | null;
  commission_entry: {
    commission_pct: number;
    commission_amount_usd: number;
    net_to_supplier_usd: number;
    status: string;
  } | null;
};

function fmtDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function money(value: number): string {
  return `$${Number(value).toFixed(2)}`;
}

export default async function BookingsPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');

  const isSupplier = viewer.role === 'supplier';

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('booking')
    .select(
      'id, guest_name, pax, service_date, service_time, unit_price_usd, gross_amount_usd, status, confirmed_at, product:product(name), supplier:organisation!booking_supplier_org_id_fkey(name), seller:organisation!booking_seller_org_id_fkey(name), commission_entry(commission_pct, commission_amount_usd, net_to_supplier_usd, status)',
    )
    .order('service_date', { ascending: true });

  const bookings = (data ?? []) as unknown as BookingRow[];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            {isSupplier ? 'Supplier' : 'Hotel / agent'}
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">Bookings</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            Confirmed only. Each booking has one commission record.
          </p>
        </div>
        <Link href="/statements" className="btn-secondary w-auto shrink-0">
          Statement
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          No confirmed bookings yet.{' '}
          {isSupplier ? (
            <>
              Pending requests wait in{' '}
              <Link href="/inbox" className="font-medium text-emerald-700 underline">
                requests to confirm
              </Link>
              .
            </>
          ) : (
            <>
              <Link href="/market" className="font-medium text-emerald-700 underline">
                Browse live drops
              </Link>{' '}
              to request seats.
            </>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => {
            const entry = b.commission_entry;
            return (
              <li key={b.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold break-words text-navy-950">
                      {b.product?.name ?? 'Activity'}
                    </h2>
                    <p className="mt-0.5 text-sm text-navy-600">
                      {fmtDate(b.service_date)} at {b.service_time.slice(0, 5)}
                    </p>
                  </div>
                  <StatusChip status={b.status} />
                </div>

                <p className="mt-2 text-sm text-navy-700">
                  {b.guest_name} · {b.pax} seat{b.pax === 1 ? '' : 's'} ·{' '}
                  {isSupplier ? `from ${b.seller?.name ?? 'seller'}` : `at ${b.supplier?.name ?? 'supplier'}`}
                </p>

                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-silver-200 pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-navy-600">Gross</dt>
                    <dd className="font-medium text-navy-950">{money(b.gross_amount_usd)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Commission</dt>
                    <dd className="font-medium text-navy-950">
                      {entry ? `${money(entry.commission_amount_usd)} (${percent(entry.commission_pct)})` : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">To supplier</dt>
                    <dd className="font-medium text-navy-950">
                      {entry ? money(entry.net_to_supplier_usd) : '—'}
                    </dd>
                  </div>
                </dl>

                {entry ? (
                  <p className="mt-2 text-xs text-navy-600">
                    Commission is <span className="font-medium text-navy-900">{entry.status}</span>.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load bookings: {error.message}
        </p>
      ) : null}
    </div>
  );
}
