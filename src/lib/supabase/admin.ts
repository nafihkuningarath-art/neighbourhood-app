import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase client with FULL access (skips security rules).
 * Only used for admin password resets and account deletion,
 * and only AFTER we have checked the caller is an admin.
 * The secret key never reaches the browser.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
