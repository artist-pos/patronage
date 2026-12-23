import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Reads the signed-in user's own profile row, private columns included
 * (email, signup source, GST number, notification settings...). Those columns
 * are not readable through a browser session since migration 244.
 *
 * Pass only an id that came from supabase.auth.getUser() / getServerUser()
 * on this request, never one from a form or URL. For another profile the
 * caller may act for, check canActForProfile() first.
 */
export async function readOwnProfile<T = Record<string, unknown>>(
  userId: string,
  columns: string
): Promise<T | null> {
  const { data } = await createAdminClient()
    .from("profiles")
    .select(columns)
    .eq("id", userId)
    .maybeSingle();
  return (data as T | null) ?? null;
}
