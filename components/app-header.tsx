import Link from 'next/link';
import type { Viewer } from '@/lib/viewer';

export function AppHeader({ viewer, unreadCount = 0 }: { viewer: Viewer; unreadCount?: number }) {
  return (
    <header className="border-b border-silver-200 bg-white">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-950 text-xs font-bold text-emerald-400">
            ZE
          </span>
          <span className="truncate text-sm font-semibold text-navy-950">Zambezi Exchange</span>
        </Link>

        {viewer.role === 'supplier' ? (
          <nav className="hidden items-center gap-1 sm:flex">
            <Link
              href="/products"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              Products
            </Link>
            <Link
              href="/drops"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              Drops
            </Link>
            <Link
              href="/inbox"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              Requests
            </Link>
            <Link
              href="/bookings"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              Bookings
            </Link>
          </nav>
        ) : viewer.role === 'seller' ? (
          <nav className="hidden items-center gap-1 sm:flex">
            <Link
              href="/market"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              Live drops
            </Link>
            <Link
              href="/requests"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              My requests
            </Link>
            <Link
              href="/bookings"
              className="rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
            >
              Bookings
            </Link>
          </nav>
        ) : null}

        <div className="flex items-center gap-3">
          <Link
            href="/notifications"
            className="relative rounded-md px-2 py-1 text-sm text-navy-700 hover:bg-silver-100"
          >
            Updates
            {unreadCount > 0 ? (
              <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            ) : null}
          </Link>
          <div className="hidden text-right text-xs leading-tight sm:block">
            <span className="block max-w-[16rem] truncate font-medium text-navy-900">
              {viewer.org.name}
            </span>
            <span className="block capitalize text-navy-600">{viewer.role}</span>
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="btn-secondary">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
