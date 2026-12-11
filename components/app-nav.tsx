'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

type Role = 'supplier' | 'seller' | 'admin';

type NavItem = {
  href: string;
  label: string;
  short: string;
  path: string;
};

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5',
  products: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z',
  drops: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  inbox: 'M4 13h4l1.5 2h5L16 13h4M4 13V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v7m-16 0v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5',
  market: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3.5 5.5-2 5-5 2 2-5 5-2Z',
  requests: 'm3 11 18-8-8 18-2-8-8-2Z',
  bookings: 'M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v16l-3-2-3 2-3-2-3 2-3-2V5Z',
  statement: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6M9 12h6',
  updates: 'M6 9a6 6 0 1 1 12 0c0 4 2 5 2 5H4s2-1 2-5Zm3 8a3 3 0 0 0 6 0',
  verify: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z',
} as const;

type IconName = keyof typeof ICONS;

function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

function itemsFor(role: Role, unreadCount: number): NavItem[] {
  const updatesLabel = unreadCount > 0 ? 'Updates' : 'Updates';

  if (role === 'admin') {
    return [
      { href: '/dashboard', label: 'Home', short: 'Home', path: 'home' },
      { href: '/admin/verify', label: 'Verify organisations', short: 'Verify', path: 'verify' },
      { href: '/notifications', label: updatesLabel, short: 'Updates', path: 'updates' },
    ];
  }

  if (role === 'supplier') {
    return [
      { href: '/dashboard', label: 'Home', short: 'Home', path: 'home' },
      { href: '/products', label: 'Products', short: 'Products', path: 'products' },
      { href: '/drops', label: 'Capacity drops', short: 'Drops', path: 'drops' },
      { href: '/inbox', label: 'Requests to confirm', short: 'Requests', path: 'inbox' },
      { href: '/bookings', label: 'Bookings', short: 'Bookings', path: 'bookings' },
    ];
  }

  return [
    { href: '/dashboard', label: 'Home', short: 'Home', path: 'home' },
    { href: '/market', label: 'Live drops', short: 'Market', path: 'market' },
    { href: '/requests', label: 'My requests', short: 'Requests', path: 'requests' },
    { href: '/bookings', label: 'Bookings', short: 'Bookings', path: 'bookings' },
    { href: '/statements', label: 'Commission statement', short: 'Statement', path: 'statement' },
  ];
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function DesktopNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const items = itemsFor(role, 0);

  return (
    <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors ${
              active
                ? 'bg-silver-100 font-semibold text-navy-950'
                : 'text-navy-700 hover:bg-silver-100 hover:text-navy-950'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ role }: { role: Role }) {
  const pathname = usePathname();
  const items = itemsFor(role, 0);

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-silver-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto flex w-full max-w-3xl">
        {items.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] leading-none transition-colors ${
                  active ? 'font-semibold text-emerald-700' : 'text-navy-600'
                }`}
              >
                <Icon name={item.path as IconName} />
                {item.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
