'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { provisionOrganisation } from '@/lib/onboarding';
import type { AuthState } from '@/lib/actions/types';

const NOT_CONFIGURED =
  'Supabase is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.';

function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'That email and password do not match.';
  if (lower.includes('email not confirmed')) return 'Confirm your email address first, then sign in.';
  if (lower.includes('already registered')) return 'That email already has an account. Sign in instead.';
  if (lower.includes('password should be at least')) return 'Use a password of at least 8 characters.';
  if (lower.includes('rate limit') || lower.includes('too many'))
    return 'Too many attempts. Wait a minute and try again.';
  return message;
}

async function siteOrigin(): Promise<string> {
  const headerList = await headers();
  return (
    headerList.get('origin') ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    'http://localhost:3000'
  );
}

export async function signInAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) return { error: 'Enter your email and password.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: friendlyAuthError(error.message) };

  redirect('/dashboard');
}

export async function signUpAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const orgName = String(formData.get('orgName') ?? '').trim();
  const kind = String(formData.get('kind') ?? '');
  const fullName = String(formData.get('fullName') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const phone = String(formData.get('phone') ?? '').trim();
  const city = String(formData.get('city') ?? '').trim() || 'Victoria Falls';
  const password = String(formData.get('password') ?? '');

  if (orgName.length < 2) return { error: 'Enter your business name.' };
  if (kind !== 'supplier' && kind !== 'seller') {
    return { error: 'Choose whether you supply capacity or sell it.' };
  }
  if (fullName.length < 2) return { error: 'Enter your full name.' };
  if (!email) return { error: 'Enter your email address.' };
  if (!phone) return { error: 'Add a phone number: it is the main contact channel here.' };
  if (password.length < 8) return { error: 'Use a password of at least 8 characters.' };

  const supabase = await createClient();
  const origin = await siteOrigin();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: {
        org_name: orgName,
        org_kind: kind,
        full_name: fullName,
        phone,
        city,
      },
    },
  });

  if (error) return { error: friendlyAuthError(error.message) };

  // Email confirmation off: a session exists, so finish onboarding now.
  if (data.session) {
    const result = await provisionOrganisation(supabase, data.user!);
    if (!result.ok) return { error: result.error };
    redirect('/pending');
  }

  return {
    message:
      'Account created. Open the confirmation link we emailed you, then sign in to finish setting up your organisation.',
  };
}
