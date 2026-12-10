import Link from 'next/link';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { LoginForm } from '@/components/login-form';

export const metadata: Metadata = { title: 'Sign in' };

const ERRORS: Record<string, string> = {
  'confirmation-link-invalid': 'That confirmation link has expired. Sign in, or sign up again.',
  'auth-callback': 'We could not complete that sign-in. Try again.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { error, message } = await searchParams;
  const notice = error ? (ERRORS[error] ?? null) : null;

  return (
    <AuthShell
      title="Sign in"
      subtitle="For verified supplier, hotel and agent accounts."
    >
      {notice ? (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {notice}
        </p>
      ) : null}
      {message === 'check-email' ? (
        <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Confirm your email address, then sign in.
        </p>
      ) : null}

      <LoginForm />

      <p className="mt-5 text-sm text-navy-600">
        No account yet?{' '}
        <Link href="/signup" className="font-medium text-emerald-700 underline underline-offset-2">
          Create an organisation account
        </Link>
      </p>
    </AuthShell>
  );
}
