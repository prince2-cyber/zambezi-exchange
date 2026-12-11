import Link from 'next/link';
import type { Viewer } from '@/lib/viewer';
import { DesktopNav } from '@/components/app-nav';
import { NotificationBell } from '@/components/notification-bell';

export function AppHeader({ viewer, unreadCount = 0 }: { viewer: Viewer; unreadCount?: number }) {
  return (
    <header className="sticky top-0 z-30 border-b border-silver-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-2.5">
        <Link href="/dashboard" className="flex min-w-0 shrink items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-950 text-[11px] font-bold tracking-wide text-emerald-400">
            ZE
          </span>
          <span className="truncate text-sm font-semibold whitespace-nowrap text-navy-950">
            <span className="md:hidden">Zambezi</span>
            <span className="hidden md:inline">Zambezi Exchange</span>
          </span>
        </Link>

        <DesktopNav role={viewer.role} />

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <NotificationBell unreadCount={unreadCount} />
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-lg px-2.5 py-2 text-sm font-medium whitespace-nowrap text-navy-700 transition-colors hover:bg-silver-100 hover:text-navy-950"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
