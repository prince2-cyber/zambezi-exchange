import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

// Server-only client for the Supabase Admin API. It is used only by account
// setup: to create a user whose email is already treated as confirmed, so
// nobody has to wait for a confirmation mail before they can sign in.
// It is never imported by a Client Component.
export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// The Admin API has no "get user by email", so page through the list. The
// project is small; this stops after a few pages.
export async function findUserByEmail(
  admin: SupabaseClient,
  email: string,
): Promise<User | null> {
  const wanted = email.trim().toLowerCase();

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;

    const found = data.users.find((user) => user.email?.toLowerCase() === wanted);
    if (found) return found;
    if (data.users.length < 200) return null;
  }

  return null;
}

// Marks an existing account as confirmed, so a person who never got the email
// can still sign in.
export async function confirmUserEmail(admin: SupabaseClient, userId: string) {
  return admin.auth.admin.updateUserById(userId, { email_confirm: true });
}
