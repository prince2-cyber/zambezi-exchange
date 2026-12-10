import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { DropForm } from '@/components/drop-form';

export const metadata: Metadata = { title: 'New capacity drop' };
export const dynamic = 'force-dynamic';

export default async function NewDropPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'supplier') redirect('/dashboard');

  const verified = viewer.org.status === 'verified';

  let products: {
    id: string;
    name: string;
    default_capacity: number;
    default_commission_pct: number;
  }[] = [];

  if (verified) {
    const supabase = await createClient();
    const { data } = await supabase
      .from('product')
      .select('id, name, default_capacity, default_commission_pct')
      .eq('supplier_org_id', viewer.org.id)
      .eq('is_active', true)
      .order('name');

    products = (data ?? []) as typeof products;
  }

  return (
    <div className="space-y-4">
      <div>
        <Link href="/drops" className="text-sm text-navy-600 hover:text-navy-900">
          ← Capacity drops
        </Link>
        <p className="mt-2 text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
          Supplier
        </p>
        <h1 className="mt-1 text-xl font-semibold text-navy-950">New capacity drop</h1>
        <p className="mt-1 text-sm leading-relaxed text-navy-600">
          One dated instance of a product. Seats open now; sellers can request until expiry.
        </p>
      </div>

      {!verified ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          Your organisation is awaiting verification. An administrator must verify you before
          you can post drops.
        </div>
      ) : products.length === 0 ? (
        <div className="card text-sm text-navy-600">
          You need at least one active product first.{' '}
          <Link href="/products/new" className="font-medium text-emerald-700 underline">
            Create a product
          </Link>
          .
        </div>
      ) : (
        <div className="card">
          <DropForm products={products} />
        </div>
      )}
    </div>
  );
}
