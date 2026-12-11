import Link from 'next/link';

export function NotificationBell({ unreadCount = 0 }: { unreadCount?: number }) {
  return (
    <Link
      href="/notifications"
      aria-label={
        unreadCount > 0 ? `Updates, ${unreadCount} unread` : 'Updates'
      }
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-navy-700 transition-colors hover:bg-silver-100 hover:text-navy-950"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-5 w-5"
      >
        <path d="M6 9a6 6 0 1 1 12 0c0 4 2 5 2 5H4s2-1 2-5Zm3 8a3 3 0 0 0 6 0" />
      </svg>
      {unreadCount > 0 ? (
        <span className="absolute top-1 right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] leading-4 font-bold text-white">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
