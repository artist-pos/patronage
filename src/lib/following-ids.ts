import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The artists in someone's Following feed: everyone they follow and everyone
 * they support. Supporting used to be its own feed; it's one list now.
 */
export async function getFollowingFeedArtistIds(supabase: SupabaseClient, userId: string): Promise<string[]> {
  const [follows, supports] = await Promise.all([
    supabase.from("follows").select("following_id").eq("follower_id", userId),
    supabase
      .from("support_subscriptions")
      .select("recipient_id")
      .eq("supporter_id", userId)
      .in("status", ["active", "one_off_paid"]),
  ]);
  const ids = [
    ...(follows.data ?? []).map((f: { following_id: string | null }) => f.following_id),
    ...(supports.data ?? []).map((s: { recipient_id: string | null }) => s.recipient_id),
  ].filter((v): v is string => !!v);
  return [...new Set(ids)];
}
