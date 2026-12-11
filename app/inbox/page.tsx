import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { percent } from '@/lib/format';
import { acceptRequestAction, declineRequestAction } from '@/lib/actions/bookings';

export const metadata: Metadata = { title: 'Requests to confirm' };
export const dynamic = 'force-dynamic';

type PendingRequest = {
  id: string;
  guest_name: string;
  guest_contact: string;
  pax: number;
  seller_note: string | null;
  created_at: string;
  capacity_drop: {
    id: string;
    service_date: string;
    service_time: string;
    status: string;
    seats_available: number;
    commission_pct: number;
    expires_at: string;
    product: { name: string; price_usd: number } | null;
  } | null;
  seller: { name: string } | null;
};

function fmtDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmed?: string; declined?: string; error?: string }>;
}) {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'supplier') redirect('/dashboard');

  const { confirmed, declined, error } = await searchParams;

  const supabase = await createClient();
  const { data, error: loadError } = await supabase
    .from('booking_request')
    .select(
      'id, guest_name, guest_contact, pax, seller_note, created_at, capacity_drop!booking_request_drop_id_fkey(id, service_date, service_time, status, seats_available, commission_pct, expires_at, product:product(name, price_usd)), seller:organisation!booking_request_seller_org_id_fkey(name)',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  const requests = (data ?? []) as unknown as PendingRequest[];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            Supplier
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">Requests to confirm</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            Seats are only taken when you confirm. Pending requests hold nothing.
          </p>
        </div>
        <Link href="/bookings" className="btn-secondary w-auto shrink-0">
          Bookings
        </Link>
      </div>

      {confirmed ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm leading-relaxed text-emerald-800">
          Confirmed. The seats are taken and the commission is recorded.
        </p>
      ) : null}
      {declined ? (
        <p className="rounded-lg bg-silver-100 px-3 py-2.5 text-sm leading-relaxed text-navy-700">
          Request declined. No seats were taken.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-700">
          {error}
        </p>
      ) : null}

      {requests.length === 0 ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          No requests are waiting. Sellers request seats from your live drops.
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => {
            const drop = r.capacity_drop;
            const price = Number(drop?.product?.price_usd ?? 0);
            const gross = price * r.pax;
            const commission = Math.round(gross * Number(drop?.commission_pct ?? 0)) / 100;
            const enough = drop !== null && drop.seats_available >= r.pax;
            return (
              <li key={r.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold break-words text-navy-950">
                      {drop?.product?.name ?? 'Activity'}
                    </h2>
                    <p className="mt-0.5 text-sm text-navy-600">
                      {r.seller?.name ?? 'Seller'}
                      {drop
                        ? ` · ${fmtDate(drop.service_date)} at ${drop.service_time.slice(0, 5)}`
                        : null}
                    </p>
                  </div>
                  <span className="chip shrink-0 bg-amber-50 text-amber-800 ring-1 ring-amber-200">
                    {r.pax} seat{r.pax === 1 ? '' : 's'}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-navy-600">Guest</dt>
                    <dd className="font-medium text-navy-950">{r.guest_name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Contact</dt>
                    <dd className="truncate font-medium text-navy-950">{r.guest_contact}</dd>
                  </div>
                </dl>

                {r.seller_note ? (
                  <p className="mt-2 rounded-lg bg-silver-50 px-3 py-2 text-xs leading-relaxed text-navy-700">
                    {r.seller_note}
                  </p>
                ) : null}

                <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-silver-200 pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-navy-600">Gross</dt>
                    <dd className="font-medium text-navy-950">${gross.toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">Commission</dt>
                    <dd className="font-medium text-navy-950">
                      {percent(drop?.commission_pct ?? 0)} · ${commission.toFixed(2)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-600">You keep</dt>
                    <dd className="font-medium text-emerald-700">
                      ${(gross - commission).toFixed(2)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-2 text-xs text-navy-600">
                  {drop
                    ? `${drop.seats_available} seat${drop.seats_available === 1 ? '' : 's'} free on this drop now.`
                    : 'The drop is no longer visible.'}
                </p>

                <div className="mt-3 space-y-2">
                  <form action={acceptRequestAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="btn-primary w-auto px-4" disabled={!enough}>
                      {enough ? 'Confirm booking' : 'Not enough seats'}
                    </button>
                  </form>

                  <form action={declineRequestAction} className="flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input
                      name="reason"
                      maxLength={200}
                      className="input min-w-0 flex-1 basis-40"
                      placeholder="Reason (optional)"
                      aria-label="Decline reason"
                    />
                    <button type="submit" className="btn-secondary shrink-0">
                      Decline
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {loadError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load requests: {loadError.message}
        </p>
      ) : null}
    </div>
  );
}
