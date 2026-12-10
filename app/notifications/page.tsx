import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { getViewer } from '@/lib/viewer';
import { markNotificationsReadAction } from '@/lib/actions/notifications';

export const metadata: Metadata = { title: 'Updates' };
export const dynamic = 'force-dynamic';

type NotificationRow = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
};

function when(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export default async function NotificationsPage() {
  if (!isSupabaseConfigured()) return <SetupNotice />;

  const viewer = await getViewer({ provision: true });
  if (!viewer) redirect('/login');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('notification')
    .select('id, kind, title, body, entity_type, entity_id, read_at, created_at')
    .order('created_at', { ascending: false })
    .limit(50);

  const rows = (data ?? []) as NotificationRow[];
  const unread = rows.filter((r) => !r.read_at).length;
  const isSeller = viewer.role === 'seller';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <h1 className="text-xl font-semibold text-navy-950">Updates</h1>
          <p className="mt-1 text-sm leading-relaxed text-navy-600">
            New requests and their outcomes. {unread === 0 ? 'Nothing unread.' : `${unread} unread.`}
          </p>
        </div>
        {unread > 0 ? (
          <form action={markNotificationsReadAction}>
            <button type="submit" className="btn-secondary">
              Mark all read
            </button>
          </form>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="card text-sm leading-relaxed text-navy-600">
          Nothing here yet. A seller's request lands here for the supplier, and the outcome lands
          here for the seller.
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((n) => (
            <li
              key={n.id}
              className={`rounded-xl border p-4 ${
                n.read_at ? 'border-silver-200 bg-white' : 'border-emerald-200 bg-emerald-50/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy-950">{n.title}</p>
                  {n.body ? (
                    <p className="mt-0.5 text-sm leading-relaxed text-navy-700">{n.body}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-navy-600">{when(n.created_at)}</p>
                </div>
                {!n.read_at ? (
                  <span className="chip shrink-0 bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300">
                    New
                  </span>
                ) : null}
              </div>
              {n.kind.startsWith('request.') ? (
                <Link
                  href={isSeller ? '/requests' : '/inbox'}
                  className="mt-2 inline-block text-xs font-medium text-emerald-700 underline"
                >
                  {isSeller ? 'See my requests' : 'See requests to confirm'}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load updates: {error.message}
        </p>
      ) : null}
    </div>
  );
}
