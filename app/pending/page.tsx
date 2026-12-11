import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { StatusChip } from '@/components/status-chip';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Awaiting verification' };
export const dynamic = 'force-dynamic';

export default async function PendingPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });

  if (!viewer) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');
    redirect('/setup');
  }

  if (viewer.org.status === 'verified' || viewer.role === 'admin') {
    redirect('/dashboard');
  }

  return (
    <div className="space-y-4">
      <section className="card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
              Account created
            </p>
            <h1 className="mt-1 text-xl font-semibold text-navy-950">{viewer.org.name}</h1>
          </div>
          <StatusChip status={viewer.org.status} />
        </div>

        <ol className="mt-5 space-y-3">
          <li className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              1
            </span>
            <div>
              <p className="text-sm font-medium text-navy-950">Account and organisation created</p>
              <p className="text-sm text-navy-600">Done — you are signed in as {viewer.email}.</p>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy-800 text-xs font-bold text-white">
              2
            </span>
            <div>
              <p className="text-sm font-medium text-navy-950">Administrator verification</p>
              <p className="text-sm text-navy-600">
                A person checks that this is a real business in Victoria Falls. Nothing to do here
                yet.
              </p>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-silver-300 text-xs font-bold text-navy-600">
              3
            </span>
            <div>
              <p className="text-sm font-medium text-navy-950">Trade</p>
              <p className="text-sm text-navy-600">
                Once verified, {viewer.role === 'supplier' ? 'you can post capacity drops' : 'you can browse live drops'}.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-silver-200 bg-silver-50 p-4">
        <p className="text-xs leading-relaxed text-navy-600">
          Verification is manual, so it may take a day. Your guest data is not visible to anyone
          outside a booking.
        </p>
        <form action="/auth/signout" method="post">
          <button type="submit" className="btn-secondary shrink-0">
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
