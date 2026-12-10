import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';

type Row = {
  period_month: string;
  gross_amount_usd: number;
  commission_pct: number;
  commission_amount_usd: number;
  net_to_supplier_usd: number;
  status: string;
  booking: {
    guest_name: string;
    pax: number;
    service_date: string;
    product: { name: string } | null;
  } | null;
  supplier: { name: string } | null;
  seller: { name: string } | null;
};

// A guest name starting with =, +, - or @ can run as a formula in a spreadsheet.
function cell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return new Response('Not signed in', { status: 401 });

  const period = new URL(request.url).searchParams.get('period') ?? '';
  if (!/^\d{4}-\d{2}$/.test(period)) {
    return new Response('Period must be YYYY-MM', { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('commission_entry')
    .select(
      'period_month, gross_amount_usd, commission_pct, commission_amount_usd, net_to_supplier_usd, status, booking:booking(guest_name, pax, service_date, product:product(name)), supplier:organisation!commission_entry_supplier_org_id_fkey(name), seller:organisation!commission_entry_seller_org_id_fkey(name)',
    )
    .eq('period_month', `${period}-01`)
    .order('created_at', { ascending: true });

  if (error) return new Response(`Could not build the statement: ${error.message}`, { status: 500 });

  const rows = (data ?? []) as unknown as Row[];
  const header = [
    'Service date',
    'Product',
    'Guest',
    'Pax',
    'Supplier',
    'Seller',
    'Gross USD',
    'Commission %',
    'Commission USD',
    'Net to supplier USD',
    'Status',
  ];

  const lines = [header.map(cell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.booking?.service_date ?? '',
        r.booking?.product?.name ?? '',
        r.booking?.guest_name ?? '',
        r.booking?.pax ?? '',
        r.supplier?.name ?? '',
        r.seller?.name ?? '',
        Number(r.gross_amount_usd).toFixed(2),
        Number(r.commission_pct).toFixed(2),
        Number(r.commission_amount_usd).toFixed(2),
        Number(r.net_to_supplier_usd).toFixed(2),
        r.status,
      ]
        .map(cell)
        .join(','),
    );
  }

  const orgSlug = viewer.org.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return new Response(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="statement-${orgSlug}-${period}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
