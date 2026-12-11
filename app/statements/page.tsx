import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { percent } from '@/lib/format';
import { setCommissionStatusAction } from '@/lib/actions/statements';

export const metadata: Metadata = { title: 'Commission statement' };
export const dynamic = 'force-dynamic';

type Entry = {
  id: string;
  period_month: string;
  gross_amount_usd: number;
  commission_pct: number;
  commission_amount_usd: number;
  net_to_supplier_usd: number;
  status: string;
  status_note: string | null;
  paid_at: string | null;
  booking: {
    guest_name: string;
    pax: number;
    service_date: string;
    product: { name: string } | null;
  } | null;
  supplier: { name: string } | null;
  seller: { name: string } | null;
};

function money(value: number): string {
  return `$${Number(value).toFixed(2)}`;
}

function monthLabel(period: string): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(
    new Date(`${period}T00:00:00`),
  );
}

const STATUS_STYLE: Record<string, string> = {
  owed: 'bg-amber-50 text-amber-800 ring-amber-200',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  disputed: 'bg-red-50 text-red-700 ring-red-200',
};

export default async function StatementsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');

  const { error: actionError } = await searchParams;
  const isSupplier = viewer.role === 'supplier';

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('commission_entry')
    .select(
      'id, period_month, gross_amount_usd, commission_pct, commission_amount_usd, net_to_supplier_usd, status, status_note, paid_at, booking:booking(guest_name, pax, service_date, product:product(name)), supplier:organisation!commission_entry_supplier_org_id_fkey(name), seller:organisation!commission_entry_seller_org_id_fkey(name)',
    )
    .order('period_month', { ascending: false })
    .order('created_at', { ascending: false });

  const entries = (data ?? []) as unknown as Entry[];

  const months = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key = entry.period_month;
    months.set(key, [...(months.get(key) ?? []), entry]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            {isSupplier ? 'Supplier' : 'Hotel / agent'}
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">Commission statement</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            {isSupplier
              ? 'Commission owed to sellers on confirmed bookings.'
              : 'Commission owed to you by suppliers on confirmed bookings.'}
          </p>
        </div>
        <Link href="/bookings" className="btn-secondary w-auto shrink-0">
          Bookings
        </Link>
      </div>

      <p className="rounded-lg bg-silver-100 px-3 py-2.5 text-xs leading-relaxed text-navy-700">
        This statement records commissions. It does not move money. Settlement happens between the
        two businesses, outside this app.
      </p>

      {actionError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-700">
          {actionError}
        </p>
      ) : null}

      {entries.length === 0 ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          No commission records yet. One appears for each confirmed booking.
        </div>
      ) : (
        Array.from(months.entries()).map(([period, rows]) => {
          const totalCommission = rows.reduce((sum, r) => sum + Number(r.commission_amount_usd), 0);
          const totalGross = rows.reduce((sum, r) => sum + Number(r.gross_amount_usd), 0);
          const owed = rows
            .filter((r) => r.status !== 'paid')
            .reduce((sum, r) => sum + Number(r.commission_amount_usd), 0);
          return (
            <section key={period} className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-navy-950">{monthLabel(period)}</h2>
                  <p className="text-sm text-navy-600">
                    {rows.length} booking{rows.length === 1 ? '' : 's'} · gross{' '}
                    {money(totalGross)} · commission {money(totalCommission)} · unpaid{' '}
                    {money(owed)}
                  </p>
                </div>
                <a
                  href={`/statements/export?period=${period.slice(0, 7)}`}
                  className="btn-secondary shrink-0"
                >
                  Download CSV
                </a>
              </div>

              <ul className="space-y-3">
                {rows.map((r) => (
                  <li key={r.id} className="card">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-navy-950">
                          {r.booking?.product?.name ?? 'Activity'}
                        </h3>
                        <p className="mt-0.5 text-sm text-navy-600">
                          {r.booking ? `${r.booking.guest_name} · ${r.booking.pax} pax · ` : ''}
                          {isSupplier
                            ? `seller ${r.seller?.name ?? '—'}`
                            : `supplier ${r.supplier?.name ?? '—'}`}
                        </p>
                      </div>
                      <span
                        className={`chip shrink-0 ring-1 ${STATUS_STYLE[r.status] ?? 'bg-silver-100 text-navy-700 ring-silver-300'}`}
                      >
                        {r.status}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-silver-200 pt-3 text-sm">
                      <div>
                        <dt className="text-xs text-navy-600">Gross</dt>
                        <dd className="font-medium text-navy-950">
                          {money(r.gross_amount_usd)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-navy-600">Commission</dt>
                        <dd className="font-medium text-navy-950">
                          {money(r.commission_amount_usd)} ({percent(r.commission_pct)})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-navy-600">To supplier</dt>
                        <dd className="font-medium text-navy-950">
                          {money(r.net_to_supplier_usd)}
                        </dd>
                      </div>
                    </dl>

                    {r.status_note ? (
                      <p className="mt-2 text-xs leading-relaxed text-navy-600">Note: {r.status_note}</p>
                    ) : null}
                    {r.paid_at ? (
                      <p className="mt-2 text-xs text-navy-600">
                        Marked paid on{' '}
                        {new Intl.DateTimeFormat('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        }).format(new Date(r.paid_at))}
                        .
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.status !== 'paid' ? (
                        <form action={setCommissionStatusAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="status" value="paid" />
                          <button type="submit" className="btn-secondary">
                            Mark paid
                          </button>
                        </form>
                      ) : null}
                      {r.status !== 'disputed' ? (
                        <form action={setCommissionStatusAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="status" value="disputed" />
                          <button type="submit" className="btn-secondary">
                            Dispute
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load the statement: {error.message}
        </p>
      ) : null}
    </div>
  );
}
