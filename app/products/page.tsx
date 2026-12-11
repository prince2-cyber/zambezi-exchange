import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { percent } from '@/lib/format';
import { toggleProductAction } from '@/lib/actions/products';

export const metadata: Metadata = { title: 'Products' };
export const dynamic = 'force-dynamic';

type ProductRow = {
  id: string;
  name: string;
  description: string | null;
  price_usd: number;
  default_capacity: number;
  default_commission_pct: number;
  is_active: boolean;
  created_at: string;
};

export default async function ProductsPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'supplier') redirect('/dashboard');

  const verified = viewer.org.status === 'verified';

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('product')
    .select('id, name, description, price_usd, default_capacity, default_commission_pct, is_active, created_at')
    .eq('supplier_org_id', viewer.org.id)
    .order('created_at', { ascending: false });

  const products = (data ?? []) as ProductRow[];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
            Supplier
          </p>
          <h1 className="mt-1 text-xl font-semibold text-navy-950">Products</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            A product is a repeatable offer. A capacity drop is one dated instance of it.
          </p>
        </div>
        {verified ? (
          <Link href="/products/new" className="btn-primary w-auto shrink-0 px-4">
            New product
          </Link>
        ) : null}
      </div>

      {!verified ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
          Your organisation is awaiting verification. An administrator must verify you before
          you can add products.
        </p>
      ) : null}

      {products.length === 0 ? (
        <div className="card text-sm text-navy-600">
          No products yet.
          {verified ? (
            <>
              {' '}
              <Link href="/products/new" className="font-medium text-emerald-700 underline">
                Create your first product
              </Link>
              .
            </>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {products.map((p) => (
            <li key={p.id} className="card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold break-words text-navy-950">{p.name}</h2>
                  {p.description ? (
                    <p className="mt-0.5 line-clamp-2 text-sm text-navy-600">{p.description}</p>
                  ) : null}
                </div>
                <span
                  className={`chip ring-1 ${
                    p.is_active
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-silver-100 text-navy-700 ring-silver-300'
                  }`}
                >
                  {p.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-navy-600">Price</dt>
                  <dd className="font-medium text-navy-950">${Number(p.price_usd).toFixed(2)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-600">Default seats</dt>
                  <dd className="font-medium text-navy-950">{p.default_capacity}</dd>
                </div>
                <div>
                  <dt className="text-xs text-navy-600">Commission</dt>
                  <dd className="font-medium text-navy-950">{percent(p.default_commission_pct)}</dd>
                </div>
              </dl>

              <form action={toggleProductAction} className="mt-3">
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="next" value={String(!p.is_active)} />
                <button type="submit" className="btn-secondary">
                  {p.is_active ? 'Deactivate' : 'Reactivate'}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load products: {error.message}
        </p>
      ) : null}
    </div>
  );
}
