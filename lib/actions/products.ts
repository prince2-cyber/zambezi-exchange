'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

export type ProductState = { error?: string };

function num(value: FormDataEntryValue | null): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

export async function createProductAction(
  _prev: ProductState,
  formData: FormData,
): Promise<ProductState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'supplier') {
    return { error: 'Only suppliers can add products.' };
  }
  if (viewer.org.status !== 'verified') {
    return { error: 'Your organisation must be verified before you can add products.' };
  }

  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const price = num(formData.get('price_usd'));
  const capacity = num(formData.get('default_capacity'));
  const commission = num(formData.get('default_commission_pct'));

  if (name.length < 2) return { error: 'Enter a product name (at least 2 characters).' };
  if (!Number.isFinite(price) || price <= 0) return { error: 'Price must be greater than zero.' };
  if (!Number.isInteger(capacity) || capacity < 1) return { error: 'Default capacity must be at least 1.' };
  if (!Number.isFinite(commission) || commission < 0 || commission > 100) {
    return { error: 'Commission must be between 0 and 100.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('product').insert({
    supplier_org_id: viewer.org.id,
    name,
    description: description || null,
    price_usd: price,
    default_capacity: capacity,
    default_commission_pct: commission,
    is_active: true,
    created_by: viewer.userId,
  });

  if (error) return { error: error.message };

  revalidatePath('/products');
  redirect('/products');
}

export async function toggleProductAction(formData: FormData) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'supplier') redirect('/dashboard');

  const id = String(formData.get('id') ?? '');
  const next = String(formData.get('next') ?? '') === 'true';
  if (!id) redirect('/products');

  const supabase = await createClient();
  const { error } = await supabase
    .from('product')
    .update({ is_active: next })
    .eq('id', id)
    .eq('supplier_org_id', viewer.org.id);

  if (error) console.error('[products] toggle failed:', error.message);

  revalidatePath('/products');
  redirect('/products');
}
