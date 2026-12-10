'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

export type DropState = { error?: string };

function num(value: FormDataEntryValue | null): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

export async function createDropAction(
  _prev: DropState,
  formData: FormData,
): Promise<DropState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'supplier') {
    return { error: 'Only suppliers can create capacity drops.' };
  }
  if (viewer.org.status !== 'verified') {
    return { error: 'Your organisation must be verified before you can post drops.' };
  }

  const productId = String(formData.get('product_id') ?? '').trim();
  const serviceDate = String(formData.get('service_date') ?? '').trim();
  const serviceTime = String(formData.get('service_time') ?? '').trim();
  const seatsTotal = num(formData.get('seats_total'));
  const commissionPct = num(formData.get('commission_pct'));
  const netPriceRaw = String(formData.get('net_price_usd') ?? '').trim();
  const netPrice = netPriceRaw ? num(netPriceRaw) : null;
  const expiresAtRaw = String(formData.get('expires_at') ?? '').trim();
  const note = String(formData.get('note') ?? '').trim();

  if (!productId) return { error: 'Choose a product.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(serviceDate)) return { error: 'Choose a service date.' };
  if (!/^\d{2}:\d{2}$/.test(serviceTime)) return { error: 'Choose a service time.' };
  if (!Number.isInteger(seatsTotal) || seatsTotal < 1) {
    return { error: 'Seats must be at least 1.' };
  }
  if (!Number.isFinite(commissionPct) || commissionPct < 0 || commissionPct > 100) {
    return { error: 'Commission must be between 0 and 100.' };
  }
  if (netPrice !== null && (!Number.isFinite(netPrice) || netPrice <= 0)) {
    return { error: 'Net price must be greater than zero.' };
  }
  if (!expiresAtRaw) return { error: 'Set an expiry time.' };

  // Zimbabwe is UTC+2 all year. The form sends local wall-clock time, so pin
  // the offset instead of letting the server timezone decide.
  const localIso = expiresAtRaw.length === 16 ? `${expiresAtRaw}:00` : expiresAtRaw;
  const expiresAt = new Date(`${localIso}+02:00`);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
    return { error: 'Expiry must be a future date and time.' };
  }

  const supabase = await createClient();

  // A drop must hang off one of the supplier's own active products.
  const { data: product, error: productError } = await supabase
    .from('product')
    .select('id, is_active')
    .eq('id', productId)
    .maybeSingle();

  if (productError) return { error: productError.message };
  if (!product) return { error: 'That product does not exist.' };
  if (!product.is_active) return { error: 'That product is paused. Turn it on first.' };

  const { error } = await supabase.from('capacity_drop').insert({
    product_id: productId,
    supplier_org_id: viewer.org.id,
    service_date: serviceDate,
    service_time: `${serviceTime}:00`,
    seats_total: seatsTotal,
    net_price_usd: netPrice,
    commission_pct: commissionPct,
    expires_at: expiresAt.toISOString(),
    status: 'open',
    note: note || null,
    created_by: viewer.userId,
  });

  if (error) return { error: error.message };

  revalidatePath('/drops');
  redirect('/drops');
}

export async function closeDropAction(formData: FormData) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'supplier') redirect('/dashboard');

  const id = String(formData.get('id') ?? '');
  if (!id) redirect('/drops');

  const supabase = await createClient();
  const { error } = await supabase
    .from('capacity_drop')
    .update({ status: 'closed' })
    .eq('id', id)
    .eq('supplier_org_id', viewer.org.id);

  if (error) console.error('[drops] close failed:', error.message);

  revalidatePath('/drops');
  redirect('/drops');
}
