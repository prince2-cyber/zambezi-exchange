'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import {
  createAdminClient,
  findUserByEmail,
  confirmUserEmail,
} from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/env';
import { provisionOrganisation } from '@/lib/onboarding';
import type { AuthState } from '@/lib/actions/types';

const NOT_CONFIGURED =
  'Supabase is not connected yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.';

function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'That email and password do not match.';
  if (lower.includes('email not confirmed'))
    return 'Your email address is not confirmed yet. Sign in again — the app confirms it for you.';
  if (lower.includes('already registered') || lower.includes('already been registered'))
    return 'That email already has an account. Sign in instead.';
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

// Signs in, then makes sure the account has an organisation. When sign-in fails
// only because the email was never confirmed (no mail arrived), confirm it with
// the service key and try once more.
async function signInAndFinish(
  email: string,
  password: string,
): Promise<{ error?: string; user?: User }> {
  const supabase = await createClient();
  let { data, error } = await supabase.auth.signInWithPassword({ email, password });

  // Sign-in only reports "email not confirmed" after the password matched, so
  // this confirmation cannot be used to take over an account.
  if (error && /email not confirmed/i.test(error.message)) {
    const admin = createAdminClient();
    const existing = admin ? await findUserByEmail(admin, email) : null;
    if (admin && existing) {
      const confirmed = await confirmUserEmail(admin, existing.id);
      if (!confirmed.error) {
        ({ data, error } = await supabase.auth.signInWithPassword({ email, password }));
      }
    }
  }

  if (error) return { error: friendlyAuthError(error.message) };
  if (!data.user) return { error: 'Sign in failed. Try again.' };

  // A missing organisation must not block sign-in: the app sends the person to
  // /setup, where they can add the details themselves.
  const result = await provisionOrganisation(supabase, data.user);
  if (!result.ok) {
    console.error('[onboarding]', result.error);
  }

  return { user: data.user };
}

export async function signInAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };

  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) return { error: 'Enter your email and password.' };

  const result = await signInAndFinish(email, password);
  if (result.error) return { error: result.error };

  const next = String(formData.get('next') ?? '');
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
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

  const metadata = {
    org_name: orgName,
    org_kind: kind,
    full_name: fullName,
    phone,
    city,
  };

  const admin = createAdminClient();

  // No email confirmation step. The Admin API creates the user with the email
  // already confirmed, then the normal password sign-in sets the session
  // cookie, so the account is usable straight away.
  if (admin) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: metadata,
    });

    if (error) {
      // The address was used before. Check the password before we touch the
      // account: a wrong password must not confirm the email or change details.
      // Supabase checks the password first and only then reports an unconfirmed
      // email, so "email not confirmed" means the password is correct.
      const exists = /already|registered|exists/i.test(error.message);
      const existing = exists ? await findUserByEmail(admin, email) : null;

      if (existing) {
        const supabase = await createClient();
        const probe = await supabase.auth.signInWithPassword({ email, password });

        if (probe.error && !/email not confirmed/i.test(probe.error.message)) {
          return {
            error:
              'That email already has an account. Sign in with its password, or use a different email.',
          };
        }

        // The password matches, so this person owns the account. Finish it now.
        const confirmed = await confirmUserEmail(admin, existing.id);
        if (confirmed.error) {
          return { error: 'That account could not be finished. Try signing in instead.' };
        }

        await admin.auth.admin.updateUserById(existing.id, {
          user_metadata: { ...existing.user_metadata, ...metadata },
        });

        const result = await signInAndFinish(email, password);
        if (result.error) return { error: result.error };
        redirect('/pending');
      }

      return { error: friendlyAuthError(error.message) };
    }

    if (!data.user) return { error: 'The account could not be created. Try again.' };

    const supabase = await createClient();
    const { data: signedIn, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      return { error: 'Account created. Sign in with your email and password to continue.' };
    }

    const result = await provisionOrganisation(supabase, signedIn.user ?? data.user, {
      orgName,
      kind,
      fullName,
      phone,
      city,
    });

    if (!result.ok) {
      // The account exists and is signed in; /setup lets the person finish.
      redirect('/setup');
    }

    redirect('/pending');
  }

  // Fallback when no service key is set: works only if email confirmation is
  // switched off in the Supabase project.
  const origin = await siteOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/callback`, data: metadata },
  });

  if (error) return { error: friendlyAuthError(error.message) };

  if (data.session) {
    const result = await provisionOrganisation(supabase, data.user!);
    if (!result.ok) redirect('/setup');
    redirect('/pending');
  }

  return {
    message:
      'Account created. Confirm the emailed link, then sign in. To skip this step, add SUPABASE_SERVICE_ROLE_KEY on the server.',
  };
}
