import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canActForProfile, getViewer } from "@/lib/auth/guards";
import { PUBLIC_PROFILE_COLUMNS, stripPrivateProfileFields } from "@/lib/columns";
import type { Profile, ProfileFilters, ProfileWithImage, PortfolioImage } from "@/types/database";

// React.cache deduplicates calls with the same args within a single request,
// eliminating the double DB fetch that occurs when generateMetadata and the
// page component both call getProfile for the same username.
/**
 * A profile row as the current viewer may see it. Private fields (email, year
 * of birth, Stripe and GST details, notification settings, signup source...)
 * are kept only for the person themself, members of their organisation, and
 * admins; everyone else gets the public row.
 *
 * The row is read with the service role so a profile still opens by direct
 * link when it is left out of public listings (a minor, a private supporter):
 * the page decides what to show, as it did before migration 244.
 */
async function asSeenByViewer(row: Profile | null): Promise<Profile | null> {
  if (!row) return null;
  const { user } = await getViewer();
  if (user && (await canActForProfile(user.id, row.id))) return row;
  return stripPrivateProfileFields(row as unknown as Record<string, unknown>) as unknown as Profile;
}

export const getProfile = cache(async (username: string): Promise<Profile | null> => {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("*")
    .eq("username", username)
    .maybeSingle();
  return asSeenByViewer(data as Profile | null);
});

export const getProfileById = cache(async (id: string): Promise<Profile | null> => {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return asSeenByViewer(data as Profile | null);
});

export async function getProfiles(
  filters: ProfileFilters = {},
  limit?: number
): Promise<ProfileWithImage[]> {
  const supabase = await createClient();
  let query = supabase
    .from("profiles")
    .select(PUBLIC_PROFILE_COLUMNS)
    .eq("is_active", true)
    .in("role", ["artist", "owner"])
    .eq("is_minor", false)
    .order("created_at", { ascending: false });

  if (filters.country) query = query.eq("country", filters.country);
  if (filters.career_stage) query = query.eq("career_stage", filters.career_stage);
  if (filters.medium) query = query.contains("medium", [filters.medium]);
  if (filters.discipline) query = query.contains("disciplines", [filters.discipline]);
  if (filters.openForCommissions) query = query.eq("open_for_commissions", true);
  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const profiles = (data ?? []) as Profile[];

  return profiles.map((p) => ({
    ...p,
    primary_image_url: p.featured_image_url ?? null,
  }));
}

export async function getPortfolioImages(
  profileId: string
): Promise<PortfolioImage[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("artworks")
    .select("*")
    .eq("profile_id", profileId)
    .eq("is_available", false)
    .order("position", { ascending: true });
  return (data ?? []) as PortfolioImage[];
}
