'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

// Admin-only. The database function re-checks the caller's role, so hiding the
// button is convenience, not the control.
export async function verifyOrganisationAction(formData: FormData) {
  const orgId = String(formData.get('orgId') ?? '');
  const viewer = await getViewer();

  if (!viewer || viewer.role !== 'admin') {
    redirect('/dashboard');
  }
  if (!orgId) {
    redirect('/admin/verify?error=missing-organisation');
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_verify_organisation', { p_org_id: orgId });

  revalidatePath('/admin/verify');

  if (error) {
    redirect(`/admin/verify?error=${encodeURIComponent(error.message)}`);
  }

  redirect('/admin/verify?verified=1');
}
