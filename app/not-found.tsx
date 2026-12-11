import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="card">
      <p className="text-xs font-semibold tracking-[0.12em] text-navy-600 uppercase">Not found</p>
      <h1 className="mt-1 text-lg font-semibold text-navy-950">This page does not exist</h1>
      <p className="mt-2 text-sm leading-relaxed text-navy-600">
        The link may be old, or the page moved.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/dashboard" className="btn-secondary">
          Go to dashboard
        </Link>
        <Link href="/" className="btn-secondary">
          Home
        </Link>
      </div>
    </div>
  );
}
