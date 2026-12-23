import { createClient } from "@/lib/supabase/client";

/**
 * Object path for a file the browser uploads straight to Storage. Every such
 * path starts with the uploader's own user id, because the bucket policies
 * (migration 244) allow writes only inside the caller's own folder. That
 * keeps one person from overwriting, or planting files beside, someone else's.
 */
export async function ownedUploadPath(rest: string): Promise<string> {
  const { data } = await createClient().auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) throw new Error("Sign in to upload files.");
  return `${uid}/${rest.replace(/^\/+/, "")}`;
}
