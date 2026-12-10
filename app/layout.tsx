import type { Metadata } from 'next';
import './globals.css';
import { AppHeader } from '@/components/app-header';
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
        {viewer?.org.isSeedDemo ? <DemoBanner /> : null}
        {viewer ? <AppHeader viewer={viewer} unreadCount={unreadCount} /> : null}
        <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-16">{children}</main>
      </body>
    </html>
  );
}
