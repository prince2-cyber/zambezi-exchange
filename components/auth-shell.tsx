import Link from 'next/link';

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="mb-6 text-center">
        <Link href="/" className="text-sm font-semibold tracking-[0.18em] text-navy-700 uppercase">
          Zambezi Exchange
        </Link>
        <p className="mt-1 text-xs text-navy-600">Victoria Falls tourism network</p>
      </div>

      <div className="card">
        <h1 className="text-xl font-semibold text-navy-950">{title}</h1>
        {subtitle ? <p className="mt-1.5 text-sm text-navy-600">{subtitle}</p> : null}
        {children}
      </div>
    </div>
  );
}
