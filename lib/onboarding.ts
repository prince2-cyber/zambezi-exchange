import type { SupabaseClient, User } from '@supabase/supabase-js';

export type ProvisionResult = { ok: true } | { ok: false; error: string };

// Signup details travel in the auth user's metadata until a session exists
// (email confirmation can interrupt signup). This creates the pending
// organisation and links the caller to it, atomically, through the
// signup_create_org() database function.
export async function provisionOrganisation(
  supabase: SupabaseClient,
  user: User,
): Promise<ProvisionResult> {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const orgName = typeof meta.org_name === 'string' ? meta.org_name.trim() : '';
  const kind =
    meta.org_kind === 'seller' ? 'seller' : meta.org_kind === 'supplier' ? 'supplier' : null;
  const fullName = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';

  if (!orgName || !kind) {
    return { ok: false, error: 'This account has no organisation details to finish signing up.' };
  }

  const { error } = await supabase.rpc('signup_create_org', {
    p_org_name: orgName,
    p_kind: kind,
    p_full_name: fullName || user.email || 'Partner',
    p_email: user.email ?? null,
    p_phone: typeof meta.phone === 'string' && meta.phone.trim() ? meta.phone.trim() : null,
    p_city: typeof meta.city === 'string' && meta.city.trim() ? meta.city.trim() : 'Victoria Falls',
  });

  if (error) {
    if (error.message.toLowerCase().includes('already linked')) {
      return { ok: true };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
