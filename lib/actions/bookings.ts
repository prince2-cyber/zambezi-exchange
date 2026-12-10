'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

// Confirming is the only way a booking exists. The database function locks the
// request and the drop, takes the seats, writes the booking, the commission row
// and the audit entry in one transaction, or none of it.
export async function acceptRequestAction(formData: FormData) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'supplier') redirect('/dashboard');

  const id = String(formData.get('id') ?? '');
  if (!id) redirect('/inbox');

  const supabase = await createClient();
  const { error } = await supabase.rpc('accept_booking_request', { p_request_id: id });

  revalidatePath('/inbox');
  revalidatePath('/bookings');
  revalidatePath('/drops');

  if (error) redirect(`/inbox?error=${encodeURIComponent(error.message)}`);
  redirect('/inbox?confirmed=1');
}

export async function declineRequestAction(formData: FormData) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'supplier') redirect('/dashboard');

  const id = String(formData.get('id') ?? '');
  const reason = String(formData.get('reason') ?? '').trim();
  if (!id) redirect('/inbox');

  const supabase = await createClient();
  const { error } = await supabase.rpc('decline_booking_request', {
    p_request_id: id,
    p_reason: reason || null,
  });

  revalidatePath('/inbox');
  revalidatePath('/bookings');

  if (error) redirect(`/inbox?error=${encodeURIComponent(error.message)}`);
  redirect('/inbox?declined=1');
}
