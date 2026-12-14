import { createClient } from "@/lib/supabase/server";
import type { ThanksKind } from "@/lib/thanks-kinds";

export { THANKS_KINDS, isThanksKind, type ThanksKind } from "@/lib/thanks-kinds";

/** What a thanks is attached to: one artwork or one project thread. */
export type ThanksTarget = { artworkId: string } | { projectId: string };

/** A thanks as visitors see it (thanks_public). Never carries an email; anonymous ones carry no identity. */
export interface PublicThanks {
  id: string;
  giver_id: string;
  artwork_id: string | null;
  project_id: string | null;
  message: string | null;
  kind: ThanksKind | null;
  position: number;
  created_at: string;
  is_anonymous: boolean;
  display_name: string;
  recipient_username: string | null;
  recipient_profile_id: string | null;
  on_profile: boolean;
}

/** A thanks as the artist who gave it edits it (their own rows, RLS-limited). */
export interface OwnThanks {
  id: string;
  recipient_profile_id: string | null;
  recipient_name: string;
  recipient_email: string | null;
  message: string | null;
  kind: ThanksKind | null;
  anonymous_by_recipient: boolean;
  accepted_at: string | null;
  declined_at: string | null;
  position: number;
  username: string | null;
}

const column = (t: ThanksTarget) => ("artworkId" in t ? (["artwork_id", t.artworkId] as const) : (["project_id", t.projectId] as const));

/**
 * The public thanks on a work or thread. Empty (not an error) on a database
 * without migration 238, so pages keep working before it runs.
 */
export async function getPublicThanks(target: ThanksTarget): Promise<PublicThanks[]> {
  const supabase = await createClient();
  const [col, id] = column(target);
  const { data, error } = await supabase
    .from("thanks_public")
    .select("*")
    .eq(col, id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return [];
  return (data ?? []) as PublicThanks[];
}

/** The artist's own editable rows for a work or thread. */
export async function getOwnThanks(target: ThanksTarget): Promise<OwnThanks[]> {
  const supabase = await createClient();
  const [col, id] = column(target);
  const { data, error } = await supabase
    .from("thanks")
    .select("id, recipient_profile_id, recipient_name, recipient_email, message, kind, anonymous_by_recipient, accepted_at, declined_at, position, profiles:recipient_profile_id (username)")
    .eq(col, id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return [];
  return ((data ?? []) as unknown as (Omit<OwnThanks, "username"> & { profiles: { username: string } | null })[]).map(
    ({ profiles, ...r }) => ({ ...r, username: profiles?.username ?? null }),
  );
}

/** The emailed-link lookup: which thanks the token is for, and whether it's still open. */
export async function getThanksByToken(token: string) {
  if (!/^[0-9a-f]{20,64}$/i.test(token)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("thanks_by_token", { p_token: token });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return data[0] as {
    id: string;
    artwork_id: string | null;
    project_id: string | null;
    giver_id: string;
    recipient_name: string;
    message: string | null;
    kind: ThanksKind | null;
    is_open: boolean;
    is_mine: boolean;
    declined: boolean;
    is_anonymous: boolean;
  };
}
