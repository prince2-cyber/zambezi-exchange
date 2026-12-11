import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { StatusChip } from '@/components/status-chip';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Dashboard' };
export const dynamic = 'force-dynamic';

const KIND_LABEL: Record<string, string> = {
  supplier: 'Supplier',
  seller: 'Hotel / agent',
  platform: 'Platform',
};

export default async function DashboardPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });

  if (!viewer) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) redirect('/login');

    return (
      <div className="card">
        <h1 className="text-lg font-semibold text-navy-950">Finish setting up</h1>
        <p className="mt-2 text-sm leading-relaxed text-navy-600">
          You are signed in as {user.email}, but this account has no organisation yet. Add the
          business details to finish.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/setup" className="btn-primary">
            Add organisation details
          </Link>
          <form action="/auth/signout" method="post">
            <button type="submit" className="btn-secondary">
              Sign out
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isAdmin = viewer.role === 'admin';
  let pendingOrgs: number | null = null;

  if (isAdmin) {
    const supabase = await createClient();
    const { count } = await supabase
      .from('organisation')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending')
      .neq('kind', 'platform');
    pendingOrgs = count ?? 0;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-navy-950">
          {viewer.fullName.split(' ')[0] || 'Welcome'}
        </h1>
        <p className="mt-1 text-sm text-navy-600">Signed in as {viewer.email}</p>
      </div>

      <section className="card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
              Your organisation
            </p>
            <h2 className="mt-1 truncate text-base font-semibold text-navy-950">
              {viewer.org.name}
            </h2>
            <p className="mt-0.5 text-sm text-navy-600">
              {KIND_LABEL[viewer.org.kind] ?? viewer.org.kind}
            </p>
          </div>
          <StatusChip status={viewer.org.status} />
        </div>

        {viewer.org.status === 'pending' && !isAdmin ? (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
            An administrator is reviewing this organisation. You can sign in at any time; trading
            unlocks the moment it is verified.
          </p>
        ) : null}

        {viewer.org.status === 'suspended' ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-700">
            This organisation is suspended and cannot trade. Contact the platform administrator.
          </p>
        ) : null}
      </section>

      {isAdmin ? (
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-navy-950">Verification queue</h2>
              <p className="mt-1 text-sm text-navy-600">
                {pendingOrgs === 0
                  ? 'No organisations are waiting.'
                  : `${pendingOrgs} organisation${pendingOrgs === 1 ? '' : 's'} waiting for review.`}
              </p>
            </div>
            <Link href="/admin/verify" className="btn-secondary">
              Review
            </Link>
          </div>
        </section>
      ) : null}

      {viewer.role === 'supplier' ? (
        <section className="card bg-silver-50">
          <h2 className="text-sm font-semibold text-navy-950">Supplier tools</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-navy-600">
            Products are the offers; drops are the dated instances sellers can request.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/products" className="btn-secondary">
              Products
            </Link>
            <Link href="/drops" className="btn-secondary">
              Capacity drops
            </Link>
            <Link href="/inbox" className="btn-secondary">
              Requests
            </Link>
            <Link href="/bookings" className="btn-secondary">
              Bookings
            </Link>
            <Link href="/statements" className="btn-secondary">
              Statement
            </Link>
          </div>
        </section>
      ) : (
        <section className="card bg-silver-50">
          <h2 className="text-sm font-semibold text-navy-950">Seller tools</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-navy-600">
            Browse unsold seats from verified suppliers and request them for a named guest.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/market" className="btn-secondary">
              Live drops
            </Link>
            <Link href="/requests" className="btn-secondary">
              My requests
            </Link>
            <Link href="/bookings" className="btn-secondary">
              Bookings
            </Link>
            <Link href="/statements" className="btn-secondary">
              Statement
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
