"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/guards";
import { createNotification } from "@/lib/notifications";
import { sendThanksEmail } from "@/lib/email";
import { isThanksKind, type ThanksKind, type ThanksTarget } from "@/lib/thanks";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
const NOT_ON = "Thanks aren’t switched on yet (migration 238).";

/** One thanks as the editor sends it. */
export interface ThanksEntry {
  /** Set for a thanks that already exists. */
  id?: string | null;
  /** Set when someone on Patronage was picked by @username. */
  profile_id?: string | null;
  /** Shown for people not on Patronage; ignored once linked to a profile. */
  name: string;
  /** For people not on Patronage. Private: used to invite and to match. */
  email?: string | null;
  message?: string | null;
  /** Artist, patron or partner. Optional. */
  kind?: ThanksKind | null;
}

/** Where a work or thread lives, what it's called and its picture, for links, notices and emails. */
async function describeTarget(supabase: Awaited<ReturnType<typeof createClient>>, target: ThanksTarget, userId: string) {
  if ("artworkId" in target) {
    const { data: w } = await supabase
      .from("artworks")
      .select("id, slug, title, caption, year, medium, dimensions, url, thumb_url, creator_id, profiles:creator_id (username, full_name)")
      .eq("id", target.artworkId)
      .maybeSingle();
    if (!w || w.creator_id !== userId) return null;
    const p = (w as unknown as { profiles: { username: string; full_name: string | null } | null }).profiles;
    return {
      path: `/${p?.username}/works/${w.slug ?? w.id}`,
      title: (w.title?.trim() || w.caption?.trim() || "Untitled").slice(0, 120),
      image: (w.url as string | null) ?? (w.thumb_url as string | null),
      // The line under the image in the email: year, medium, size.
      detail: [w.year, w.medium, w.dimensions].map((v) => (v == null ? "" : String(v).trim())).filter(Boolean).join(" · ") || null,
      kindLabel: "artwork" as const,
      artistName: p?.full_name ?? p?.username ?? "An artist",
    };
  }
  const { data: pr } = await supabase
    .from("projects")
    .select("id, slug, title, artist_id, profiles!projects_artist_id_fkey (username, full_name)")
    .eq("id", target.projectId)
    .maybeSingle();
  if (!pr || pr.artist_id !== userId) return null;
  const p = (pr as unknown as { profiles: { username: string; full_name: string | null } | null }).profiles;
  // The email shows the thread as it stands: its latest update with a picture.
  const { data: latest } = await supabase
    .from("project_updates")
    .select("image_url, caption")
    .eq("project_id", pr.id)
    .not("image_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const caption = (latest?.caption as string | null)?.trim() ?? "";
  return {
    path: `/threads/${pr.slug ?? pr.id}`,
    title: pr.title as string,
    image: (latest?.image_url as string | null) ?? null,
    detail: caption ? (caption.length > 220 ? `${caption.slice(0, 217).trimEnd()}…` : caption) : null,
    kindLabel: "project" as const,
    artistName: p?.full_name ?? p?.username ?? "An artist",
  };
}

/**
 * Replaces the thanks on one of the artist's works or threads. With `append`
 * (the post composer adding to a project that may already have thanks), it only
 * adds: nothing is removed and people already thanked there are skipped.
 * New people on Patronage get a notification; new emails get the thanks by email.
 * An email is never matched to an account here: the account holder is offered
 * it in Studio and chooses, so Thanks can't be used to test who's registered.
 */
export async function saveThanks(
  target: ThanksTarget,
  entries: ThanksEntry[],
  opts: { append?: boolean } = {},
): Promise<{ error?: string; emailed?: number }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in first." };

  const where = await describeTarget(supabase, target, user.id);
  if (!where) return { error: "You can only thank people on your own work." };

  const rows = entries
    .map((e) => ({
      id: e.id && UUID.test(e.id) ? e.id : null,
      profile_id: e.profile_id && UUID.test(e.profile_id) ? e.profile_id : null,
      name: String(e.name ?? "").trim().slice(0, 80),
      email: String(e.email ?? "").trim().toLowerCase() || null,
      message: String(e.message ?? "").trim().slice(0, 500) || null,
      kind: isThanksKind(e.kind) ? e.kind : null,
    }))
    .filter((r) => r.name || r.profile_id);
  if (rows.length > 60) return { error: "That’s more than 60 people. Trim the list and try again." };
  const bad = rows.find((r) => !r.id && !r.profile_id && r.email && !EMAIL.test(r.email));
  if (bad) return { error: `“${bad.email}” doesn’t look like an email address.` };
  if (rows.some((r) => r.profile_id === user.id)) return { error: "You can’t thank yourself." };

  const col = "artworkId" in target ? "artwork_id" : "project_id";
  const targetId = "artworkId" in target ? target.artworkId : target.projectId;

  const { data: existing, error: readErr } = await supabase
    .from("thanks")
    .select("id, recipient_profile_id, recipient_email")
    .eq(col, targetId)
    .eq("giver_id", user.id);
  if (readErr) return { error: /thanks/.test(readErr.message) ? NOT_ON : readErr.message };
  if (opts.append) {
    // Only new people, after the ones already there.
    const had = new Set((existing ?? []).flatMap((r) => [r.recipient_profile_id, r.recipient_email]).filter(Boolean) as string[]);
    const fresh = rows.filter((r) => !r.id && !(r.profile_id && had.has(r.profile_id)) && !(r.email && had.has(r.email)));
    rows.splice(0, rows.length, ...fresh);
  }
  const offset = opts.append ? (existing ?? []).length : 0;
  const keep = new Set(rows.map((r) => r.id).filter(Boolean));
  const gone = opts.append ? [] : (existing ?? []).map((r) => r.id as string).filter((id) => !keep.has(id));
  if (gone.length) {
    const { error } = await supabase.from("thanks").delete().in("id", gone);
    if (error) return { error: error.message };
  }

  const toNotify: string[] = [];
  const toEmail: { to: string; name: string; token: string; message: string | null }[] = [];

  for (const [i, r] of rows.entries()) {
    if (r.id) {
      const { error } = await supabase
        .from("thanks")
        .update({ message: r.message, kind: r.kind, position: i, ...(r.profile_id ? {} : { recipient_name: r.name }) })
        .eq("id", r.id)
        .eq("giver_id", user.id);
      if (error) return { error: error.message };
      continue;
    }
    let name = r.name;
    let kind = r.kind;
    if (r.profile_id) {
      const { data: p } = await supabase.from("profiles").select("full_name, username, role").eq("id", r.profile_id).maybeSingle();
      if (!p) return { error: "One of the people you picked couldn’t be found." };
      name = (p.full_name ?? p.username ?? name).slice(0, 80);
      // Not chosen: file them under their own account type.
      if (!kind) kind = p.role === "patron" ? "patron" : p.role === "partner" ? "partner" : p.role === "artist" || p.role === "owner" ? "artist" : null;
    }
    const { data: ins, error } = await supabase
      .from("thanks")
      .insert({
        giver_id: user.id,
        [col]: targetId,
        recipient_profile_id: r.profile_id,
        recipient_name: name,
        recipient_email: r.profile_id ? null : r.email,
        message: r.message,
        kind,
        position: offset + i,
      })
      .select("token")
      .single();
    if (error || !ins) return { error: /thanks/.test(error?.message ?? "") ? NOT_ON : error?.message ?? "Couldn’t save." };
    if (r.profile_id) toNotify.push(r.profile_id);
    else if (r.email) toEmail.push({ to: r.email, name, token: ins.token as string, message: r.message });
  }

  for (const id of toNotify) {
    createNotification(id, "thanks", `${where.artistName} thanked you`, `On ${where.title}. It’s in your Thanks in Studio.`, where.path).catch(console.error);
  }
  for (const e of toEmail) {
    sendThanksEmail({
      to: e.to,
      recipientName: e.name,
      artistName: where.artistName,
      workTitle: where.title,
      workDetail: where.detail,
      kindLabel: where.kindLabel,
      imageUrl: where.image,
      message: e.message,
      link: `${SITE_URL}${where.path}?thanks=${e.token}`,
    }).catch(console.error);
  }

  revalidatePath(where.path);
  return { emailed: toEmail.length };
}

/** Accept a thanks: by the emailed token, or by id for one sent to this account's email. */
export async function acceptThanks(input: { token?: string; id?: string }): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in first." };
  const { data, error } = await supabase.rpc("accept_thanks", {
    p_token: input.token && /^[0-9a-f]{20,64}$/i.test(input.token) ? input.token : null,
    p_id: input.id && UUID.test(input.id) ? input.id : null,
  });
  if (error) return { error: /accept_thanks/.test(error.message) ? NOT_ON : error.message };
  if (!data) return { error: "This thanks can’t be accepted from this account." };
  revalidatePath("/studio/thanks");
  return {};
}

/** "Maybe next time": the thanks stays on the work, unlinked. */
// public: the emailed token is the capability; the RPC checks it.
export async function declineThanks(token: string): Promise<{ error?: string }> {
  if (!/^[0-9a-f]{20,64}$/i.test(token)) return { error: "This link isn’t valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_thanks", { p_token: token });
  return error ? { error: error.message } : {};
}

/** The person thanked decides how it shows for them. The artist's record and links are unchanged. */
export async function setMyThanks(
  id: string,
  change: { hidden?: boolean; onProfile?: boolean; anonymous?: boolean },
): Promise<{ error?: string }> {
  if (!UUID.test(id)) return { error: "Not found." };
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_thanks", {
    p_id: id,
    p_hidden: change.hidden ?? null,
    p_on_profile: change.onProfile ?? null,
    p_anonymous: change.anonymous ?? null,
  });
  if (error) return { error: error.message };
  revalidatePath("/studio/thanks");
  return {};
}

/** From the emailed link, with or without an account: the person thanked chooses whether they're named. */
// public: the emailed token is the capability; the RPC checks it.
export async function setThanksAnonymousByToken(token: string, anonymous: boolean): Promise<{ error?: string }> {
  if (!/^[0-9a-f]{20,64}$/i.test(token)) return { error: "This link isn’t valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_thanks_anonymous_by_token", { p_token: token, p_anonymous: anonymous });
  return error ? { error: error.message } : {};
}