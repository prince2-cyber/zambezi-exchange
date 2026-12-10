import Link from 'next/link';
import type { Metadata } from 'next';
import { AuthShell } from '@/components/auth-shell';
import { SignupForm } from '@/components/signup-form';

export const metadata: Metadata = { title: 'Create an account' };

export default function SignupPage() {
  return (
    <AuthShell
      title="Create an organisation account"
      subtitle="Your organisation starts as pending. An administrator verifies it before you can trade."
    >
      <SignupForm />

      <p className="mt-5 text-sm text-navy-600">
        Already registered?{' '}
        <Link href="/login" className="font-medium text-emerald-700 underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
