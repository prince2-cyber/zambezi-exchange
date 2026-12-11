import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { OrgSetupForm } from '@/components/org-setup-form';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Finish setting up' };
export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/setup');

  const viewer = await getViewer();
  if (viewer) redirect('/dashboard');

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const text = (key: string) => (typeof meta[key] === 'string' ? (meta[key] as string) : undefined);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-navy-950">Finish setting up</h1>
        <p className="mt-1 text-sm leading-relaxed text-navy-600">
          Your account is signed in as {user.email}, but it has no organisation yet. Add the
          business details to finish. Nothing is charged and no email is needed.
        </p>
      </div>

      <section className="card">
        <OrgSetupForm
          defaults={{
            orgName: text('org_name'),
            kind: text('org_kind'),
            fullName: text('full_name'),
            phone: text('phone'),
            city: text('city'),
          }}
        />
      </section>

      <form action="/auth/signout" method="post">
        <button type="submit" className="btn-secondary">
          Sign out
        </button>
      </form>
    </div>
  );
}
