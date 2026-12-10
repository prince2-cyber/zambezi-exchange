'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

export async function markNotificationsReadAction() {
  const viewer = await getViewer();
  if (!viewer) redirect('/login');

  const supabase = await createClient();
  const { error } = await supabase.rpc('mark_notifications_read');
  if (error) console.error('[notifications] mark read failed:', error.message);

  revalidatePath('/notifications');
  revalidatePath('/dashboard');
  redirect('/notifications');
}
