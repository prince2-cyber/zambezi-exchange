'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

export type RequestState = { error?: string };

function num(value: FormDataEntryValue | null): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

export async function createRequestAction(
  _prev: RequestState,
  formData: FormData,
): Promise<RequestState> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'seller') {
    return { error: 'Only sellers can request seats.' };
  }
  if (viewer.org.status !== 'verified') {
    return { error: 'Your organisation must be verified before you can request seats.' };
  }

  const dropId = String(formData.get('drop_id') ?? '').trim();
  const guestName = String(formData.get('guest_name') ?? '').trim();
  const guestContact = String(formData.get('guest_contact') ?? '').trim();
  const pax = num(formData.get('pax'));
  const note = String(formData.get('note') ?? '').trim();

  if (!dropId) return { error: 'Choose a drop.' };
  if (guestName.length < 1 || guestName.length > 120) {
    return { error: 'Enter the guest name (up to 120 characters).' };
  }
  if (guestContact.length < 3 || guestContact.length > 120) {
    return { error: 'Enter a guest contact, such as a phone number or email.' };
  }
  if (!Number.isInteger(pax) || pax < 1 || pax > 999) {
    return { error: 'Seats must be a whole number from 1 to 999.' };
  }

  const supabase = await createClient();

  // The database function re-checks the role, the verification state, the drop
  // status, the expiry and the seats left. Nothing here is trusted alone.
  const { error } = await supabase.rpc('create_booking_request', {
    p_drop_id: dropId,
    p_guest_name: guestName,
    p_guest_contact: guestContact,
    p_pax: pax,
    p_note: note || null,
  });

  if (error) return { error: error.message };

  revalidatePath('/requests');
  revalidatePath('/market');
  redirect('/requests?requested=1');
}

export async function withdrawRequestAction(formData: FormData) {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== 'seller') redirect('/dashboard');

  const id = String(formData.get('id') ?? '');
  if (!id) redirect('/requests');

  const supabase = await createClient();
  const { error } = await supabase.rpc('withdraw_booking_request', { p_request_id: id });
  if (error) console.error('[requests] withdraw failed:', error.message);

  revalidatePath('/requests');
  redirect('/requests');
}
