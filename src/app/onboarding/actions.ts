"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseAgeFields, parseEstablishedYear } from "@/lib/age";
import { redirect } from "next/navigation";
import { isSelectableCountry } from "@/lib/constants/countries";
import { validLocalBoardId } from "@/lib/local-boards";
import { resolveEditTarget } from "@/lib/partner-org";
import { normaliseUsername, usernameProblem } from "@/lib/username";

/**
 * Saves the form. Someone's own profile is upserted (it may not exist yet during
 * onboarding). An organisation always exists already, and a member may update it
 * but not insert it, so that path is a plain update.
 */
async function writeProfile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  targetId: string,
  forOrg: boolean,
  profileData: Record<string, unknown>,
) {
  if (!forOrg) return supabase.from("profiles").upsert(profileData);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, ...fields } = profileData;
  return supabase.from("profiles").update(fields).eq("id", targetId);
}

async function maybeSetVerifiedAt(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  role: string | null,
  bio: string | null,
  avatarUrl: string | null,
  disciplines: string[]
) {
  if (role !== "artist" && role !== "owner") return;

  // Check existing verified_at — avoid overwriting
  const { data: existing } = await supabase
    .from("profiles")
    .select("verified_at")
    .eq("id", userId)
    .maybeSingle();
  if (existing?.verified_at) return;

  if (!bio || !avatarUrl || disciplines.length === 0) return;

  const { count: artworkCount } = await supabase
    .from("artworks")
    .select("*", { count: "exact", head: true })
    .eq("profile_id", userId);

  if ((artworkCount ?? 0) >= 3) {
    // The badge is Patronage's to give (migration 244 blocks it from a user's
    // own session); the conditions were just checked here, server-side.
    await createAdminClient()
      .from("profiles")
      .update({ verified_at: new Date().toISOString() })
      .eq("id", userId);
  }
}

// Read from the database, never from the form.
async function isPartnerProfile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profileId: string
): Promise<boolean> {
  const { data } = await supabase.from("profiles").select("role").eq("id", profileId).maybeSingle();
  return (data as { role?: string } | null)?.role === "partner";
}

export interface ProfileFormState {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
  success?: boolean;
}

export async function upsertProfileAction(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated." };

  // A form that edits an organisation names it; members may save it.
  const targetId = await resolveEditTarget(supabase, user.id, formData.get("org_id"));
  if (!targetId) return { error: "You don't have access to that organisation." };
  const forOrg = targetId !== user.id;

  const username = normaliseUsername(formData.get("username"));
  const full_name = (formData.get("full_name") as string)?.trim() || null;
  const bio = (formData.get("bio") as string)?.trim() || null;
  const city = (formData.get("city") as string)?.trim() || null;
  // Structured location from the picker. Empty means the artist chose "somewhere
  // else" or is outside the taxonomy — their typed `city` above still stands,
  // and the columns go null rather than holding a stale earlier match.
  const city_id = (formData.get("city_id") as string)?.trim() || null;
  const region_id = (formData.get("region_id") as string)?.trim() || null;
  // Absent until migration 193 is live and the picker has boards to offer.
  const boardSubmitted = formData.has("local_board_id");
  const boardRaw = (formData.get("local_board_id") as string)?.trim() || null;
  // Which arts body the artist names as theirs (189). Private, and unrelated to
  // region_id above: it changes nobody's regional page.
  const arts_org_id = (formData.get("arts_org_id") as string)?.trim() || null;
  const country = (formData.get("country") as string) || null;
  const career_stage = (formData.get("career_stage") as string) || null;
  const mediumRaw = (formData.get("medium") as string) ?? "";
  const medium = mediumRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const disciplinesRaw = (formData.get("disciplines") as string) ?? "";
  const disciplines = disciplinesRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const website_url = (formData.get("website_url") as string)?.trim() || null;
  const instagram_handle = (formData.get("instagram_handle") as string)?.trim().replace(/^@/, "") || null;

  // Demographic fields (opt-in, private). An organisation's year is the year
  // it was established, not a birth year (migration 246).
  const age = (await isPartnerProfile(supabase, targetId))
    ? parseEstablishedYear(formData)
    : parseAgeFields(formData);
  if (age.error) return { fieldErrors: { year_of_birth: age.error } };
  const year_of_birth = age.yearOfBirth;

  const identity_tags = formData.getAll("identity_tags") as string[];

  // Validate username: say what's wrong with what arrived, not just the rule.
  const usernameError = usernameProblem(username);
  if (usernameError) return { fieldErrors: { username: usernameError } };

  // Check username uniqueness (excluding self)
  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .neq("id", targetId)
    .maybeSingle();

  if (existing) return { fieldErrors: { username: "Username already taken." } };

  // Country is required — it drives the Artists directory tiers (NZ/AUS vs
  // International) and the country filter, so a blank leaves a profile
  // unplaceable. Validated here too: server actions are public endpoints.
  if (!country) return { fieldErrors: { country: "Country is required." } };
  if (!isSelectableCountry(country))
    return { fieldErrors: { country: "Select a valid country." } };

  const profileData: Record<string, unknown> = {
    id: targetId,
    username,
    full_name,
    bio,
    city,
    city_id,
    region_id,
    // Organisations only, and only when the picker sent it (migration 239).
    ...(formData.has("is_nationwide")
      ? { is_nationwide: formData.get("is_nationwide") === "true" }
      : {}),
    ...(boardSubmitted
      ? { local_board_id: await validLocalBoardId(supabase, boardRaw, region_id) }
      : {}),
    arts_org_id,
    // A hand-picked location is settled, so it drops off the admin review list.
    location_needs_review: false,
    country: country || null,
    career_stage: career_stage || null,
    medium: medium.length > 0 ? medium : null,
    website_url,
    instagram_handle,
    year_of_birth,
    age_confirmed_adult: age.confirmedAdult,
    identity_tags,
  };
  // Only write disciplines when values are present — omitting it avoids
  // triggering the NOT NULL constraint for partners/patrons who don't
  // have a DisciplineInput in their form.
  if (disciplines.length > 0) {
    profileData.disciplines = disciplines;
  }

  // Commission fields — only written when the submitting form carried them
  // (guards against other forms that share this action resetting the flag).
  if (formData.get("has_commission_fields")) {
    profileData.open_for_commissions = formData.get("open_for_commissions") === "on";
    profileData.commission_info =
      (formData.get("commission_info") as string)?.trim() || null;
  }

  const { error } = await writeProfile(supabase, targetId, forOrg, profileData);

  if (error) return { error: error.message };

  // Check if this artist has just become verified for the first time
  const { data: savedProfile } = await supabase
    .from("profiles")
    .select("role, avatar_url")
    .eq("id", targetId)
    .maybeSingle();
  await maybeSetVerifiedAt(
    supabase,
    targetId,
    savedProfile?.role ?? null,
    bio,
    savedProfile?.avatar_url ?? null,
    disciplines
  );

  // Safety net: ensure weekly_digest is on for anyone who reached the profile
  // step without the role page having set it (e.g. Google OAuth with a
  // pre-selected role that bypassed applyRole). Only fires when the flag is
  // still false to avoid clobbering an explicit opt-out.
  if (user.email && !forOrg) {
    await supabase
      .from("profiles")
      .update({ marketing_subscription: true, weekly_digest: true })
      .eq("id", user.id)
      .eq("marketing_subscription", false);
  }

  redirect(`/${username}`);
}

export async function updateProfileAction(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Not authenticated." };

  // A form that edits an organisation names it; members may save it.
  const targetId = await resolveEditTarget(supabase, user.id, formData.get("org_id"));
  if (!targetId) return { error: "You don't have access to that organisation." };
  const forOrg = targetId !== user.id;

  const username = normaliseUsername(formData.get("username"));
  const full_name = (formData.get("full_name") as string)?.trim() || null;
  const bio = (formData.get("bio") as string)?.trim() || null;
  const city = (formData.get("city") as string)?.trim() || null;
  const city_id = (formData.get("city_id") as string)?.trim() || null;
  const region_id = (formData.get("region_id") as string)?.trim() || null;
  const boardSubmitted = formData.has("local_board_id");
  const boardRaw = (formData.get("local_board_id") as string)?.trim() || null;
  const arts_org_id = (formData.get("arts_org_id") as string)?.trim() || null;
  const country = (formData.get("country") as string) || null;
  const career_stage = (formData.get("career_stage") as string) || null;
  const mediumRaw = (formData.get("medium") as string) ?? "";
  const medium = mediumRaw.split(",").map((s) => s.trim()).filter(Boolean);
  const disciplinesRaw = (formData.get("disciplines") as string) ?? "";
  const disciplines = disciplinesRaw.split(",").map((s) => s.trim()).filter(Boolean);
  const website_url = (formData.get("website_url") as string)?.trim() || null;
  const instagram_handle = (formData.get("instagram_handle") as string)?.trim().replace(/^@/, "") || null;

  const age = (await isPartnerProfile(supabase, targetId))
    ? parseEstablishedYear(formData)
    : parseAgeFields(formData);
  if (age.error) return { fieldErrors: { year_of_birth: age.error } };
  const year_of_birth = age.yearOfBirth;

  const identity_tags = formData.getAll("identity_tags") as string[];

  const usernameError = usernameProblem(username);
  if (usernameError) return { fieldErrors: { username: usernameError } };

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .neq("id", targetId)
    .maybeSingle();

  if (existing) return { fieldErrors: { username: "Username already taken." } };
  if (!country) return { fieldErrors: { country: "Country is required." } };
  if (!isSelectableCountry(country))
    return { fieldErrors: { country: "Select a valid country." } };

  const profileData: Record<string, unknown> = {
    id: targetId,
    username,
    full_name,
    bio,
    city,
    city_id,
    region_id,
    // Organisations only, and only when the picker sent it (migration 239).
    ...(formData.has("is_nationwide")
      ? { is_nationwide: formData.get("is_nationwide") === "true" }
      : {}),
    ...(boardSubmitted
      ? { local_board_id: await validLocalBoardId(supabase, boardRaw, region_id) }
      : {}),
    arts_org_id,
    location_needs_review: false,
    country: country || null,
    career_stage: career_stage || null,
    medium: medium.length > 0 ? medium : null,
    website_url,
    instagram_handle,
    year_of_birth,
    age_confirmed_adult: age.confirmedAdult,
    identity_tags,
  };

  if (disciplines.length > 0) {
    profileData.disciplines = disciplines;
  }

  if (formData.get("has_commission_fields")) {
    profileData.open_for_commissions = formData.get("open_for_commissions") === "on";
    profileData.commission_info =
      (formData.get("commission_info") as string)?.trim() || null;
  }

  const { error } = await writeProfile(supabase, targetId, forOrg, profileData);
  if (error) return { error: error.message };

  const { data: savedProfile } = await supabase
    .from("profiles")
    .select("role, avatar_url")
    .eq("id", targetId)
    .maybeSingle();
  await maybeSetVerifiedAt(
    supabase,
    targetId,
    savedProfile?.role ?? null,
    bio,
    savedProfile?.avatar_url ?? null,
    disciplines
  );

  return { success: true };
}
