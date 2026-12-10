import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { provisionOrganisation } from '@/lib/onboarding';

// Landing point for the Supabase confirmation email.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const origin = request.nextUrl.origin;

  if (!code || !isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=confirmation-link-invalid`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=confirmation-link-invalid`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    // The organisation was deferred during signup; create it now that a session exists.
    await provisionOrganisation(supabase, user);
  }

  return NextResponse.redirect(`${origin}/pending`);
}
