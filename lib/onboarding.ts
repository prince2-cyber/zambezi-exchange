import type { SupabaseClient, User } from '@supabase/supabase-js';

export type ProvisionResult = { ok: true } | { ok: false; error: string };

export type OrgDetails = {
  orgName: string;
  kind: 'supplier' | 'seller';
  fullName: string;
  phone: string;
  city: string;
};

// Signup details travel in the auth user's metadata until a session exists
// (email confirmation can interrupt signup). This creates the pending
// organisation and links the caller to it, atomically, through the
// signup_create_org() database function. Explicit details win over metadata.
export async function provisionOrganisation(
  supabase: SupabaseClient,
  user: User,
  details?: Partial<OrgDetails>,
): Promise<ProvisionResult> {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;

  const pick = (key: keyof OrgDetails, metaKey: string) => {
    const explicit = details?.[key];
    if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
    const stored = meta[metaKey];
    return typeof stored === 'string' ? stored.trim() : '';
  };

  const orgName = pick('orgName', 'org_name');
  const kind =
    details?.kind === 'seller' || meta.org_kind === 'seller'
      ? 'seller'
      : details?.kind === 'supplier' || meta.org_kind === 'supplier'
        ? 'supplier'
        : null;
  const fullName = pick('fullName', 'full_name');
  const phone = pick('phone', 'phone');
  const city = pick('city', 'city');

  if (!orgName || !kind) {
    return { ok: false, error: 'This account has no organisation details to finish signing up.' };
  }

  const { error } = await supabase.rpc('signup_create_org', {
    p_org_name: orgName,
    p_kind: kind,
    p_full_name: fullName || user.email || 'Partner',
    p_email: user.email ?? null,
    p_phone: phone || null,
    p_city: city || 'Victoria Falls',
  });

  if (error) {
    if (error.message.toLowerCase().includes('already linked')) {
      return { ok: true };
    }
    if (error.message.toLowerCase().includes('not authenticated')) {
      return { ok: false, error: 'Your session ended. Sign in again to finish setup.' };
    }
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
