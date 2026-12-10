import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { provisionOrganisation } from '@/lib/onboarding';

export type OrgKind = 'supplier' | 'seller' | 'platform';
export type ViewerRole = 'supplier' | 'seller' | 'admin';
export type OrgStatus = 'pending' | 'verified' | 'suspended';

export type Viewer = {
  userId: string;
  email: string | null;
  fullName: string;
  role: ViewerRole;
  org: {
    id: string;
    name: string;
    kind: OrgKind;
    status: OrgStatus;
    isSeedDemo: boolean;
  };
};

type Supabase = Awaited<ReturnType<typeof createClient>>;

type ProfileRow = {
  id: string;
  role: ViewerRole;
  full_name: string;
  organisation: {
    id: string;
    name: string;
    kind: OrgKind;
    status: OrgStatus;
    is_seed_demo: boolean;
  } | null;
};

async function fetchProfile(supabase: Supabase, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from('app_user')
    // Two foreign keys join these tables (app_user.org_id and
    // organisation.verified_by), so name the one we want.
    .select('id, role, full_name, organisation!app_user_org_id_fkey(id, name, kind, status, is_seed_demo)')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as unknown as ProfileRow;
}

// The tenant and role come from the database, never from the URL or the client.
export async function getViewer({ provision = false } = {}): Promise<Viewer | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  let profile = await fetchProfile(supabase, user.id);

  if (!profile && provision) {
    const result = await provisionOrganisation(supabase, user);
    if (!result.ok) {
      console.error('[onboarding]', result.error);
      return null;
    }
    profile = await fetchProfile(supabase, user.id);
  }

  if (!profile?.organisation) return null;

  return {
    userId: user.id,
    email: user.email ?? null,
    fullName: profile.full_name,
    role: profile.role,
    org: {
      id: profile.organisation.id,
      name: profile.organisation.name,
      kind: profile.organisation.kind,
      status: profile.organisation.status,
      isSeedDemo: profile.organisation.is_seed_demo,
    },
  };
}
