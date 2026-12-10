import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { ProductForm } from '@/components/product-form';

export const metadata: Metadata = { title: 'New product' };
export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');
  if (viewer.role !== 'supplier') redirect('/dashboard');

  return (
    <div className="space-y-4">
      <div>
        <Link href="/products" className="text-sm text-navy-600 hover:text-navy-900">
          ← Products
        </Link>
        <p className="mt-2 text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
          Supplier
        </p>
        <h1 className="mt-1 text-xl font-semibold text-navy-950">New product</h1>
        <p className="mt-1 text-sm leading-relaxed text-navy-600">
          Define the offer once. Each drop is a dated instance of it.
        </p>
      </div>

      {viewer.org.status !== 'verified' ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          Your organisation is awaiting verification. An administrator must verify you before
          you can add products.
        </div>
      ) : (
        <div className="card">
          <ProductForm />
        </div>
      )}
    </div>
  );
}
