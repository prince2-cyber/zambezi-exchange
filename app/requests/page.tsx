import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { StatusChip } from '@/components/status-chip';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { withdrawRequestAction } from '@/lib/actions/requests';

export const metadata: Metadata = { title: 'My requests' };
export const dynamic = 'force-dynamic';

type RequestRow = {
  id: string;
  guest_name: string;
  guest_contact: string;
  pax: number;
  status: string;
  seller_note: string | null;
  decline_reason: string | null;
  created_at: string;
  capacity_drop: {
    id: string;
    service_date: string;
    service_time: string;
    product: { name: string } | null;
    supplier: { name: string } | null;
  } | null;
};

function fmtDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ requested?: string }>;
}) {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'seller') redirect('/dashboard');

  const { requested } = await searchParams;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('booking_request')
    .select(
      'id, guest_name, guest_contact, pax, status, seller_note, decline_reason, created_at, capacity_drop!booking_request_drop_id_fkey(id, service_date, service_time, product:product(name), supplier:organisation!capacity_drop_supplier_org_id_fkey(name))',
    )
    .eq('seller_org_id', viewer.org.id)
    .order('created_at', { ascending: false });

  const requests = (data ?? []) as unknown as RequestRow[];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            Hotel / agent
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">My requests</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            A request becomes a booking only when the supplier confirms it.
          </p>
        </div>
        <Link href="/market" className="btn-primary w-auto shrink-0 px-4">
          Browse drops
        </Link>
      </div>

      {requested ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2.5 text-sm leading-relaxed text-emerald-800">
          Request sent. The supplier will confirm or decline it.
        </p>
      ) : null}

      {requests.length === 0 ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          No requests yet.{' '}
          <Link href="/market" className="font-medium text-emerald-700 underline">
            Browse live drops
          </Link>
          .
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => (
            <li key={r.id} className="card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold break-words text-navy-950">
                    {r.capacity_drop?.product?.name ?? 'Activity'}
                  </h2>
                  <p className="mt-0.5 text-sm text-navy-600">
                    {r.capacity_drop?.supplier?.name ?? 'Supplier'}
                    {r.capacity_drop
                      ? ` · ${fmtDate(r.capacity_drop.service_date)} at ${r.capacity_drop.service_time.slice(0, 5)}`
                      : null}
                  </p>
                </div>
                <StatusChip status={r.status} />
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-navy-600">Guest</dt>
                  <dd className="font-medium text-navy-950">
                    {r.guest_name} · {r.pax} seat{r.pax === 1 ? '' : 's'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-600">Contact</dt>
                  <dd className="truncate font-medium text-navy-950">{r.guest_contact}</dd>
                </div>
              </dl>

              {r.seller_note ? (
                <p className="mt-2 text-xs leading-relaxed text-navy-600">{r.seller_note}</p>
              ) : null}

              {r.status === 'declined' && r.decline_reason ? (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700">
                  Declined: {r.decline_reason}
                </p>
              ) : null}

              {r.status === 'pending' ? (
                <form action={withdrawRequestAction} className="mt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="btn-secondary">
                    Withdraw request
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load requests: {error.message}
        </p>
      ) : null}
    </div>
  );
}
