'use client';

import Link from 'next/link';

// Last-resort screen: a server error must still look like the app and offer a
// way forward, not a raw stack trace.
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card">
      <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">
        Something went wrong
      </p>
      <h1 className="mt-1 text-lg font-semibold text-navy-950">This screen could not load</h1>
      <p className="mt-2 text-sm leading-relaxed text-navy-600">
        Your data is safe. Try again, or go back to the dashboard.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={reset} className="btn-secondary">
          Try again
        </button>
        <Link href="/dashboard" className="btn-secondary">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
