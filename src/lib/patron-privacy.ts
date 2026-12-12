import type { Profile } from "@/types/database";

type PrivacyFields = Pick<Profile, "role" | "private_supporter" | "collection_public">;

/**
 * Private supporter (migration 170): a patron's identity is masked for
 * everyone but the owner. Artists and partners can't be private supporters —
 * same rule as the profile page.
 */
export function isMaskedSupporter(profile: PrivacyFields): boolean {
  const isArtist = profile.role === "artist" || profile.role === "owner";
  return !isArtist && profile.role !== "partner" && !!profile.private_supporter;
}

/**
 * Whether a holder's collection is hidden from visitors: either they're a
 * private supporter, or they've switched "Collection visible on profile" off.
 * Owners always see their own collection — callers check that separately.
 */
export function isCollectionHiddenFromVisitors(profile: PrivacyFields): boolean {
  return isMaskedSupporter(profile) || profile.collection_public === false;
}
