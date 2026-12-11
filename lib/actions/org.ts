'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { provisionOrganisation } from '@/lib/onboarding';
import { getViewer } from '@/lib/viewer';

export type OrgSetupState = {
  error?: string;
};

// Finishes signup for a person who is signed in but has no organisation yet.
// This happens when the account was created but the organisation step failed.
export async function createOrganisationAction(
  _prev: OrgSetupState,
  formData: FormData,
): Promise<OrgSetupState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/setup');

  const existing = await getViewer();
  if (existing) redirect('/dashboard');

  const orgName = String(formData.get('orgName') ?? '').trim();
  const kind = String(formData.get('kind') ?? '');
  const fullName = String(formData.get('fullName') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const city = String(formData.get('city') ?? '').trim() || 'Victoria Falls';

  if (orgName.length < 2) return { error: 'Enter your business name.' };
  if (kind !== 'supplier' && kind !== 'seller') {
    return { error: 'Choose whether you supply capacity or sell it.' };
  }
  if (fullName.length < 2) return { error: 'Enter your full name.' };
  if (!phone) return { error: 'Add a phone number: it is the main contact channel here.' };

  const result = await provisionOrganisation(supabase, user, {
    orgName,
    kind,
    fullName,
    phone,
    city,
  });

  if (!result.ok) return { error: result.error };

  // Keep the details on the account, so a later repair has what it needs.
  const admin = createAdminClient();
  if (admin) {
    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        org_name: orgName,
        org_kind: kind,
        full_name: fullName,
        phone,
        city,
      },
    });
  }

  revalidatePath('/dashboard');
  redirect('/pending');
}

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
