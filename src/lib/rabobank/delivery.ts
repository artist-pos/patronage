import { createAdminClient } from "@/lib/supabase/admin";
import { ensureLedgerId, createLedgerEntry } from "@/lib/provenance";
import { detectOrientation } from "@/lib/image";
import { nzLocalToUtcIso } from "@/lib/rabobank/time";
import { findAuthUserIdByEmail } from "@/lib/supabase/find-user-by-email";
import { generateWorkSlug, slugify } from "@/lib/slugify";

/**
 * Rabobank Te Puke delivery (migration 237). The artist hands over the finished
 * work and its process in one go. Submit goes straight through, no approval
 * step: the work on the artist's profile, the process as a backdated project
 * thread, and the work transferred to the client's patron account (managed by
 * Patronage in trust) and shown in their collection.
 */

export const DELIVERY_LIMITS = {
  title: 200,
  year: 20,
  medium: 200,
  dimensions: 100,
  description: 5000,
  caption: 2000,
  items: 80,
} as const;

/** 200MB, the same cap as a feed post. */
export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;

export interface DeliveryItem {
  id: string;
  kind: "image" | "video";
  url: string;
  thumb_url: string | null;
  width: number | null;
  height: number | null;
  caption: string;
  /** YYYY-MM-DD, the day it actually happened. */
  date: string;
}

export interface DeliveryWork {
  title: string;
  year: string;
  medium: string;
  dimensions: string;
  description: string;
  completed_on: string;
  image_url: string;
  thumb_url: string | null;
  width: number | null;
  height: number | null;
}

export interface Delivery {
  id: string;
  artist_profile_id: string;
  owner_profile_id: string;
  thread_title: string;
  work: DeliveryWork;
  items: DeliveryItem[];
  status: "draft" | "submitted";
  submitted_at: string | null;
  artwork_id: string | null;
  project_id: string | null;
  ledger_id: string | null;
  updated_at: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- rows come straight from Supabase */
function fromRow(r: any): Delivery {
  return {
    id: r.id,
    artist_profile_id: r.artist_profile_id,
    owner_profile_id: r.owner_profile_id,
    thread_title: r.thread_title ?? "",
    work: {
      title: r.work_title ?? "",
      year: r.work_year ?? "",
      medium: r.work_medium ?? "",
      dimensions: r.work_dimensions ?? "",
      description: r.work_description ?? "",
      completed_on: r.work_completed_on ?? "",
      image_url: r.work_image_url ?? "",
      thumb_url: r.work_thumb_url ?? null,
      width: r.work_width ?? null,
      height: r.work_height ?? null,
    },
    items: Array.isArray(r.items) ? (r.items as DeliveryItem[]) : [],
    status: r.status,
    submitted_at: r.submitted_at,
    artwork_id: r.artwork_id,
    project_id: r.project_id,
    ledger_id: r.ledger_id,
    updated_at: r.updated_at,
  };
}

export async function getDeliveryForArtist(profileId: string): Promise<Delivery | null> {
  const { data } = await createAdminClient()
    .from("rabobank_delivery")
    .select("*")
    .eq("artist_profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? fromRow(data) : null;
}

export async function getDeliveries(): Promise<Delivery[]> {
  const { data } = await createAdminClient().from("rabobank_delivery").select("*").order("created_at", { ascending: true });
  return (data ?? []).map(fromRow);
}

export async function getDelivery(id: string): Promise<Delivery | null> {
  const { data } = await createAdminClient().from("rabobank_delivery").select("*").eq("id", id).maybeSingle();
  return data ? fromRow(data) : null;
}

// ── Draft cleaning ────────────────────────────────────────────────────────────

const STORAGE_PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/`;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : null);
/** Only files uploaded to our own storage, never an arbitrary URL. */
const ownUrl = (v: unknown) => (typeof v === "string" && STORAGE_PREFIX.length > 30 && v.startsWith(STORAGE_PREFIX) ? v : null);
const day = (v: unknown) => (typeof v === "string" && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : "");

export function cleanWork(w: Partial<DeliveryWork> | undefined): DeliveryWork {
  return {
    title: str(w?.title, DELIVERY_LIMITS.title),
    year: str(w?.year, DELIVERY_LIMITS.year),
    medium: str(w?.medium, DELIVERY_LIMITS.medium),
    dimensions: str(w?.dimensions, DELIVERY_LIMITS.dimensions),
    description: typeof w?.description === "string" ? w.description.slice(0, DELIVERY_LIMITS.description) : "",
    completed_on: day(w?.completed_on),
    image_url: ownUrl(w?.image_url) ?? "",
    thumb_url: ownUrl(w?.thumb_url),
    width: int(w?.width),
    height: int(w?.height),
  };
}

export function cleanItems(items: unknown): DeliveryItem[] {
  if (!Array.isArray(items)) return [];
  const out: DeliveryItem[] = [];
  for (const raw of items.slice(0, DELIVERY_LIMITS.items)) {
    const url = ownUrl(raw?.url);
    if (!url) continue;
    out.push({
      id: typeof raw.id === "string" ? raw.id.slice(0, 64) : crypto.randomUUID(),
      kind: raw.kind === "video" ? "video" : "image",
      url,
      thumb_url: ownUrl(raw.thumb_url),
      width: int(raw.width),
      height: int(raw.height),
      caption: typeof raw.caption === "string" ? raw.caption.slice(0, DELIVERY_LIMITS.caption) : "",
      date: day(raw.date),
    });
  }
  return out;
}

/** What still stops a submit, in the artist's words. Empty means ready. */
export function missingForSubmit(work: DeliveryWork, items: DeliveryItem[], threadTitle: string): string[] {
  const m: string[] = [];
  if (!threadTitle.trim()) m.push("A title for the process thread");
  if (!work.image_url) m.push("A photo of the finished work");
  if (!work.title.trim()) m.push("The work's title");
  if (!work.medium.trim()) m.push("The medium");
  if (!work.dimensions.trim()) m.push("The size");
  if (!work.completed_on) m.push("The date it was finished");
  if (items.length === 0) m.push("At least one process photo or video");
  const undated = items.filter((i) => !i.date).length;
  if (undated) m.push(`A date on ${undated === 1 ? "one process item" : `${undated} process items`}`);
  return m;
}

/**
 * Midday in Auckland on that day, so the date never slips across a timezone.
 * `step` adds minutes, so several posts on one day keep the artist's order.
 */
const middayNz = (d: string, step = 0) => {
  const base = nzLocalToUtcIso(`${d}T12:00`);
  return base ? new Date(new Date(base).getTime() + step * 60_000).toISOString() : new Date().toISOString();
};

// ── Submit ────────────────────────────────────────────────────────────────────

/**
 * Makes everything from the draft. Idempotent per step: a retry after a
 * failure picks up from what was already made (artwork_id / project_id are
 * stored as each step lands).
 */
export async function submitDelivery(d: Delivery): Promise<{ error?: string; ledgerId?: string }> {
  if (d.status === "submitted" && d.ledger_id) return { ledgerId: d.ledger_id };
  const missing = missingForSubmit(d.work, d.items, d.thread_title ?? "");
  if (missing.length) return { error: `Still needed: ${missing.join(", ").toLowerCase()}.` };

  const admin = createAdminClient();
  const artistId = d.artist_profile_id;
  const w = d.work;
  const items = [...d.items].sort((a, b) => a.date.localeCompare(b.date));

  // 1. The work, on the artist's profile. Created as the artist's own, then
  //    transferred below, so the provenance record starts with them.
  let artworkId = d.artwork_id;
  if (!artworkId) {
    const year = /^\d{4}$/.test(w.year) ? Number(w.year) : Number(w.completed_on.slice(0, 4));
    const { count } = await admin.from("artworks").select("id", { count: "exact", head: true }).eq("profile_id", artistId);
    const { data: art, error } = await admin
      .from("artworks")
      .insert({
        profile_id: artistId,
        creator_id: artistId,
        current_owner_id: artistId,
        url: w.image_url,
        thumb_url: w.thumb_url,
        title: w.title,
        year,
        medium: w.medium,
        dimensions: w.dimensions,
        description: w.description.trim() || null,
        natural_width: w.width,
        natural_height: w.height,
        orientation: w.width && w.height ? detectOrientation(w.width, w.height) : null,
        is_available: false,
        content_type: "image",
        position: count ?? 0,
        source: "self_registered",
        created_at: middayNz(w.completed_on),
      })
      .select("id")
      .single();
    if (error || !art) return { error: error?.message ?? "Could not create the work." };
    artworkId = art.id as string;
    await admin.from("rabobank_delivery").update({ artwork_id: artworkId, updated_at: new Date().toISOString() }).eq("id", d.id);
  }

  // 2. The process thread, linked to the work.
  let projectId = d.project_id;
  if (!projectId) {
    const { data: proj, error } = await admin
      .from("projects")
      .insert({
        artist_id: artistId,
        title: d.thread_title,
        description: `From sketch to final artwork: ${w.title}.`,
        artwork_id: artworkId,
        created_at: middayNz(items[0].date),
      })
      .select("id")
      .single();
    if (error || !proj) return { error: error?.message ?? "Could not create the thread." };
    projectId = proj.id as string;

    // Process posts, each backdated to the day it happened. The finished work
    // closes the thread, reusing the same image so it's never uploaded twice.
    const posts = items.map((i, n) => ({
      artist_id: artistId,
      project_id: projectId,
      content_type: i.kind,
      image_url: i.kind === "image" ? i.url : null,
      thumb_url: i.kind === "image" ? i.thumb_url : null,
      video_url: i.kind === "video" ? i.url : null,
      image_width: i.width,
      image_height: i.height,
      orientation: i.width && i.height ? detectOrientation(i.width, i.height) : null,
      caption: i.caption.trim() || null,
      update_tag: n === 0 ? "concept" : "update",
      created_at: middayNz(i.date, n),
    }));
    posts.push({
      artist_id: artistId,
      project_id: projectId,
      content_type: "image",
      image_url: w.image_url,
      thumb_url: w.thumb_url,
      video_url: null,
      image_width: w.width,
      image_height: w.height,
      orientation: w.width && w.height ? detectOrientation(w.width, w.height) : null,
      update_tag: "complete",
      caption: [w.title, [w.medium, w.dimensions, w.year].filter(Boolean).join(", "), w.description.trim()].filter(Boolean).join("\n\n"),
      // Always last in the thread, even if a process item shares its date.
      created_at: w.completed_on >= items[items.length - 1].date ? middayNz(w.completed_on, items.length) : middayNz(items[items.length - 1].date, items.length),
    });
    const { error: postErr } = await admin.from("project_updates").insert(posts);
    if (postErr) {
      await admin.from("projects").delete().eq("id", projectId);
      return { error: postErr.message };
    }
    await admin.from("rabobank_delivery").update({ project_id: projectId, updated_at: new Date().toISOString() }).eq("id", d.id);
  }

  // 3. Transfer to the client's patron account, shown in their collection and
  //    named on the work's page. The provenance ledger records the creation
  //    and the transfer; the QR code points at that record.
  const ledgerId = await ensureLedgerId(artworkId);
  const ownerId = d.owner_profile_id;
  const { data: current } = await admin.from("artworks").select("current_owner_id").eq("id", artworkId).maybeSingle();
  if (current?.current_owner_id !== ownerId) {
    const { error } = await admin
      .from("artworks")
      .update({ current_owner_id: ownerId, is_available: false, collection_visible: true, owner_public: true })
      .eq("id", artworkId);
    if (error) return { error: `The transfer didn't go through: ${error.message}` };
    const { data: owner } = await admin.from("profiles").select("acquired_works").eq("id", ownerId).maybeSingle();
    const acquired: string[] = owner?.acquired_works ?? [];
    if (!acquired.includes(artworkId)) {
      await admin.from("profiles").update({ acquired_works: [...acquired, artworkId] }).eq("id", ownerId);
    }
    await createLedgerEntry({
      artworkId,
      ledgerId,
      entryType: "transferred",
      fromOwnerId: artistId,
      toOwnerId: ownerId,
      transferMethod: "direct",
      notes: "Commissioned through Patronage.",
    });
  }

  await ensureDeliverySlugs({ ...d, artwork_id: artworkId, project_id: projectId });

  const { error: doneErr } = await admin
    .from("rabobank_delivery")
    .update({ status: "submitted", submitted_at: new Date().toISOString(), ledger_id: ledgerId, updated_at: new Date().toISOString() })
    .eq("id", d.id);
  if (doneErr) return { error: doneErr.message };
  return { ledgerId };
}

/**
 * Readable addresses for the work and the thread. Only fills empty ones, so a
 * link that's been shared never changes. The pages work by id without one, so
 * a failure here is logged and the delivery carries on.
 */
export async function ensureDeliverySlugs(d: Delivery): Promise<void> {
  const admin = createAdminClient();
  if (d.artwork_id) {
    const { data: art } = await admin.from("artworks").select("title, year, slug").eq("id", d.artwork_id).maybeSingle();
    const base = art && !art.slug ? generateWorkSlug(art.title, art.year) : "";
    if (base) {
      const { data: rows } = await admin.from("artworks").select("slug").eq("profile_id", d.artist_profile_id).like("slug", `${base}%`);
      const { error } = await admin.from("artworks").update({ slug: freeSlug(base, rows) }).eq("id", d.artwork_id).is("slug", null);
      if (error) console.error("[delivery] work slug", error.message);
    }
  }
  if (d.project_id) {
    const [{ data: proj }, { data: artist }] = await Promise.all([
      admin.from("projects").select("title, slug").eq("id", d.project_id).maybeSingle(),
      admin.from("profiles").select("username").eq("id", d.artist_profile_id).maybeSingle(),
    ]);
    // Thread slugs are unique across the site, so they lead with the artist (migration 128).
    const base = proj && !proj.slug && artist?.username ? slugify(`${artist.username} ${proj.title}`) : "";
    if (base) {
      const { data: rows } = await admin.from("projects").select("slug").like("slug", `${base}%`);
      const { error } = await admin.from("projects").update({ slug: freeSlug(base, rows) }).eq("id", d.project_id).is("slug", null);
      if (error) console.error("[delivery] thread slug", error.message);
    }
  }
}

function freeSlug(base: string, rows: { slug: string | null }[] | null): string {
  const taken = new Set((rows ?? []).map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

// ── Changes after submit ──────────────────────────────────────────────────────

/**
 * The artist reopens the form after submitting. Applies their changes to what
 * submit made: the work's details and photo, the thread title, and the process
 * posts (matched to the form's items by their file, so posts the artist added
 * on the thread themselves are never touched). The transfer and the provenance
 * record stay as they are.
 */
export async function updateSubmittedDelivery(
  d: Delivery,
  work: DeliveryWork,
  nextItems: DeliveryItem[],
  threadTitle: string,
): Promise<{ error?: string }> {
  if (d.status !== "submitted" || !d.artwork_id || !d.project_id) return { error: "This hasn't been submitted yet." };
  const missing = missingForSubmit(work, nextItems, threadTitle);
  if (missing.length) return { error: `Still needed: ${missing.join(", ").toLowerCase()}.` };

  const admin = createAdminClient();
  const w = work;
  const items = [...nextItems].sort((a, b) => a.date.localeCompare(b.date));
  const year = /^\d{4}$/.test(w.year) ? Number(w.year) : Number(w.completed_on.slice(0, 4));

  const { error: artErr } = await admin
    .from("artworks")
    .update({
      url: w.image_url,
      thumb_url: w.thumb_url,
      title: w.title,
      year,
      medium: w.medium,
      dimensions: w.dimensions,
      description: w.description.trim() || null,
      natural_width: w.width,
      natural_height: w.height,
      orientation: w.width && w.height ? detectOrientation(w.width, w.height) : null,
      created_at: middayNz(w.completed_on),
    })
    .eq("id", d.artwork_id);
  if (artErr) return { error: `The work didn't update: ${artErr.message}` };

  const { error: projErr } = await admin
    .from("projects")
    .update({ title: threadTitle, created_at: middayNz(items[0].date) })
    .eq("id", d.project_id);
  if (projErr) return { error: `The thread didn't update: ${projErr.message}` };

  const { data: posts, error: postsErr } = await admin
    .from("project_updates")
    .select("id, image_url, video_url, update_tag")
    .eq("project_id", d.project_id);
  if (postsErr) return { error: postsErr.message };
  const byUrl = new Map<string, string>();
  for (const p of posts ?? []) {
    const u = (p.image_url ?? p.video_url) as string | null;
    if (u && p.update_tag !== "complete") byUrl.set(u, p.id as string);
  }

  // Process posts: update the ones still there, add the new ones.
  for (const [n, i] of items.entries()) {
    const fields = {
      caption: i.caption.trim() || null,
      update_tag: n === 0 ? "concept" : "update",
      created_at: middayNz(i.date, n),
    };
    const existing = byUrl.get(i.url);
    const { error } = existing
      ? await admin.from("project_updates").update(fields).eq("id", existing)
      : await admin.from("project_updates").insert({
          ...fields,
          artist_id: d.artist_profile_id,
          project_id: d.project_id,
          content_type: i.kind,
          image_url: i.kind === "image" ? i.url : null,
          thumb_url: i.kind === "image" ? i.thumb_url : null,
          video_url: i.kind === "video" ? i.url : null,
          image_width: i.width,
          image_height: i.height,
          orientation: i.width && i.height ? detectOrientation(i.width, i.height) : null,
        });
    if (error) return { error: `A process post didn't save: ${error.message}` };
  }

  // Ones taken out of the form come off the thread. Only posts this form made.
  const kept = new Set(items.map((i) => i.url));
  const removed = d.items.filter((i) => !kept.has(i.url)).map((i) => byUrl.get(i.url)).filter((id): id is string => !!id);
  if (removed.length) {
    const { error } = await admin.from("project_updates").delete().in("id", removed);
    if (error) return { error: `A removed post is still on the thread: ${error.message}` };
  }

  // The finished-work post that closes the thread.
  const done = (posts ?? []).find((p) => p.update_tag === "complete" && p.image_url === d.work.image_url)
    ?? (posts ?? []).find((p) => p.update_tag === "complete");
  if (done) {
    const last = items[items.length - 1].date;
    await admin
      .from("project_updates")
      .update({
        image_url: w.image_url,
        thumb_url: w.thumb_url,
        image_width: w.width,
        image_height: w.height,
        orientation: w.width && w.height ? detectOrientation(w.width, w.height) : null,
        caption: [w.title, [w.medium, w.dimensions, w.year].filter(Boolean).join(", "), w.description.trim()].filter(Boolean).join("\n\n"),
        created_at: w.completed_on >= last ? middayNz(w.completed_on, items.length) : middayNz(last, items.length),
      })
      .eq("id", done.id);
  }

  const { error: rowErr } = await admin
    .from("rabobank_delivery")
    .update({
      thread_title: threadTitle,
      work_title: w.title || null,
      work_year: w.year || null,
      work_medium: w.medium || null,
      work_dimensions: w.dimensions || null,
      work_description: w.description || null,
      work_completed_on: w.completed_on || null,
      work_image_url: w.image_url || null,
      work_thumb_url: w.thumb_url,
      work_width: w.width,
      work_height: w.height,
      items,
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.id);
  return rowErr ? { error: rowErr.message } : {};
}

// ── Admin setup ───────────────────────────────────────────────────────────────

/**
 * Links the artist and the client's patron account, creating that account on
 * first use. The email is one Patronage controls for now (managed in trust);
 * switching it to the client's own address later hands the account over.
 */
export async function setupDelivery(input: {
  artistUsername: string;
  ownerName: string;
  ownerEmail: string;
  /** Bryce names the thread himself on his page; admin may leave it empty. */
  threadTitle?: string;
  /** Shown on the patron page, e.g. "Te Puke". */
  city?: string;
}): Promise<{ error?: string; id?: string }> {
  const admin = createAdminClient();
  const city = (input.city ?? "").trim().slice(0, 80);
  const username = input.artistUsername.trim().replace(/^@/, "").toLowerCase();
  const ownerName = input.ownerName.trim().slice(0, 120);
  const email = input.ownerEmail.trim().toLowerCase();
  const threadTitle = (input.threadTitle ?? "").trim().slice(0, 120);
  if (!username || !ownerName) return { error: "Fill in the artist and the account name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email for the account." };

  const { data: artist } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (!artist) return { error: `No profile with the username "${username}".` };

  // The client's account: reuse it if this email already has one, else create it.
  let ownerId = await findAuthUserIdByEmail(admin, email);
  if (ownerId) {
    const { data: p } = await admin.from("profiles").select("id, role").eq("id", ownerId).maybeSingle();
    if (p && p.role !== "patron") {
      return { error: `That email already belongs to a ${p.role} account. Use an address only for this client.` };
    }
    if (!p) {
      const { error } = await admin.from("profiles").insert({ id: ownerId, username: await uniqueUsername(ownerName), role: "patron", email, full_name: ownerName, account_status: "active", ...(city && { city, country: "NZ" }) });
      if (error) return { error: error.message };
    }
  } else {
    const { data: created, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: ownerName, source: "rabobank_delivery" } });
    if (error || !created.user) return { error: error?.message ?? "Could not create the account." };
    ownerId = created.user.id;
    const { error: pErr } = await admin.from("profiles").insert({ id: ownerId, username: await uniqueUsername(ownerName), role: "patron", email, full_name: ownerName, account_status: "active", ...(city && { city, country: "NZ" }) });
    if (pErr) return { error: pErr.message };
  }
  if (ownerId === artist.id) return { error: "The artist and the client can't be the same account." };

  const existing = await getDeliveryForArtist(artist.id);
  if (existing) {
    if (existing.status === "submitted") return { error: "This delivery is already submitted." };
    const { error } = await admin
      .from("rabobank_delivery")
      .update({ owner_profile_id: ownerId, ...(threadTitle && { thread_title: threadTitle }), updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    return error ? { error: error.message } : { id: existing.id };
  }
  const { data, error } = await admin
    .from("rabobank_delivery")
    .insert({ artist_profile_id: artist.id, owner_profile_id: ownerId, thread_title: threadTitle })
    .select("id")
    .single();
  return error || !data ? { error: error?.message ?? "Could not save." } : { id: data.id as string };
}

async function uniqueUsername(seed: string): Promise<string> {
  const admin = createAdminClient();
  const base = slugify(seed).slice(0, 24).replace(/-+$/, "") || "patron";
  let username = base;
  for (let n = 1; ; n++) {
    const { data } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
    if (!data) return username;
    username = `${base}-${n}`;
  }
}

/** What the QR code on the back opens: the work's page, through its permanent /w/ address. */
export const workQrUrl = (ledgerId: string) =>
  `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz"}/w/${ledgerId}`;

export const provenanceUrl = (ledgerId: string) =>
  `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz"}/provenance/${ledgerId}`;
