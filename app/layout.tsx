import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import { AppHeader } from '@/components/app-header';
import { BottomNav } from '@/components/app-nav';
import { DemoBanner } from '@/components/demo-banner';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = {
  title: {
    default: 'Zambezi Exchange',
    template: '%s · Zambezi Exchange',
  },
  description:
    'Victoria Falls hotels, agents and activity operators trading last-minute capacity with a recorded commission trail.',
};

export const viewport: Viewport = {
  themeColor: '#061220',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer().catch(() => null);

  let unreadCount = 0;
  if (viewer) {
    try {
      const supabase = await createClient();
      const { count } = await supabase
        .from('notification')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null);
      unreadCount = count ?? 0;
    } catch {
      unreadCount = 0;
    }
  }

  return (
    <html lang="en">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-navy-950 focus:shadow-lg"
        >
          Skip to content
        </a>
        {viewer?.org.isSeedDemo ? <DemoBanner /> : null}
        {viewer ? <AppHeader viewer={viewer} unreadCount={unreadCount} /> : null}
        <main
          id="main"
          className={`mx-auto w-full max-w-3xl px-4 pt-6 ${viewer ? 'pb-28 md:pb-16' : 'pb-16'}`}
        >
          {children}
        </main>
        <footer className="mx-auto w-full max-w-3xl px-4 pt-2 pb-24 text-xs leading-relaxed text-navy-600 md:pb-8">
          <p>Commission records only. This app does not hold or move money.</p>
          <p className="mt-1">
            <Link href="/privacy" className="underline decoration-silver-400 underline-offset-2">
              Privacy notice
            </Link>
          </p>
        </footer>
        {viewer ? <BottomNav role={viewer.role} /> : null}
      </body>
    </html>
  );
}
