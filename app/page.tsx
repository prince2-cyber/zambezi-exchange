import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SetupNotice } from '@/components/setup-notice';
import { getViewer } from '@/lib/viewer';
import { isSupabaseConfigured } from '@/lib/env';

// Session-dependent: never prerender, or a signed-in visitor gets a cached landing page.
export const dynamic = 'force-dynamic';

const STEPS = [
  {
    title: 'Release capacity',
    body: 'A supplier posts the seats it will not sell: date, time, seats left, expiry.',
  },
  {
    title: 'Book it',
    body: 'A hotel or agent requests seats for a named guest. The supplier confirms.',
  },
  {
    title: 'Commission recorded',
    body: 'Every confirmed booking writes an immutable commission entry both sides can check.',
  },
];

export default async function HomePage() {
  const viewer = await getViewer().catch(() => null);
  if (viewer) redirect('/dashboard');

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-navy-950 p-6 text-white sm:p-8">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-emerald-400 uppercase">
          Victoria Falls · verified trade network
        </p>
        <h1 className="mt-3 text-2xl leading-tight font-semibold sm:text-3xl">
          Unsold seats, sold before they spoil.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-silver-300">
          Hotels, agents and activity operators trade tonight&apos;s spare capacity — and the
          commission is recorded as it happens, not reconstructed at month end.
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/signup"
            className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-emerald-400"
          >
            Create an organisation account
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg border border-navy-700 px-4 py-2.5 text-sm font-semibold text-silver-200 transition-colors hover:border-silver-400"
          >
            Sign in
          </Link>
        </div>

        <p className="mt-5 text-xs leading-relaxed text-silver-400">
          No funds are held or moved here. Commissions are recorded; settlement happens between
          the two partners.
        </p>
      </section>

      {!isSupabaseConfigured() ? <SetupNotice /> : null}

      <section className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <div key={step.title} className="card">
            <span className="text-xs font-semibold text-emerald-600">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h2 className="mt-1 text-sm font-semibold text-navy-950">{step.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-navy-600">{step.body}</p>
          </div>
        ))}
      </section>

      <section className="card bg-silver-50">
        <h2 className="text-sm font-semibold text-navy-950">Who it is for</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-navy-600">
          Independent lodges, guest houses, activity operators and local booking agents — not the
          large groups. Accounts are verified by hand before an organisation can trade, so a seat
          is always booked with a real counterparty.
        </p>
      </section>
    </div>
  );
}
