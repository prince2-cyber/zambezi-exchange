'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

// Records what the two parties agree happened. No money moves.
export async function setCommissionStatusAction(formData: FormData) {
  const viewer = await getViewer();
  if (!viewer) redirect('/login');

  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const note = String(formData.get('note') ?? '').trim();

  if (!id || !['paid', 'disputed', 'owed'].includes(status)) redirect('/statements');

  const supabase = await createClient();
  const { error } = await supabase.rpc('set_commission_status', {
    p_entry_id: id,
    p_status: status,
    p_note: note || null,
  });

  revalidatePath('/statements');
  revalidatePath('/bookings');

  if (error) redirect(`/statements?error=${encodeURIComponent(error.message)}`);
  redirect('/statements');
}
