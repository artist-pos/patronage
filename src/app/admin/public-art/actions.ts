"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { metresBetween } from "@/lib/public-art-format";

/**
 * Reviewing "Suggest a work". Accepting applies the fields the admin ticked to the registry record (or creates
 * the record for a new work), credits the community source, and, if ticked, publishes the photo: it is copied
 * from the private suggestions bucket to the public media bucket with the photographer's credit.
 */

const back = (msg?: string) => redirect(`/admin/public-art${msg ? `?error=${encodeURIComponent(msg)}` : ""}`);
const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type Suggestion = {
  id: string; kind: string; artwork_id: string | null; country_code: string | null; title: string | null; artist: string | null;
  type_slug: string | null; year: number | null; materials: string | null; lat: number | null; lng: number | null; address: string | null;
  details: string | null; source_url: string | null; photo_path: string | null; photo_licence_given: boolean; submitter_name: string | null;
  submitter_profile_id: string | null; status: string; created_at: string;
};

async function reviewer() {
  if (!(await isAdmin())) back("Admins only.");
  const { data: { user } } = await (await createClient()).auth.getUser();
  return user!.id;
}

/** A new artist for a credited name, with a pending match to any artist already using that name. */
async function artistFor(db: ReturnType<typeof createAdminClient>, name: string): Promise<string> {
  const base = slugify(name) || "artist";
  const { data: taken } = await db.from("public_art_artists").select("id, slug, name").like("slug", `${base}%`);
  const slugs = new Set((taken ?? []).map((a) => a.slug));
  let slug = base;
  for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;
  const words = name.trim().split(/\s+/);
  const { data: created, error } = await db
    .from("public_art_artists")
    .insert({ slug, name: name.trim(), name_sort: words.length > 1 ? `${words.at(-1)}, ${words.slice(0, -1).join(" ")}` : name.trim(), kind: "person" })
    .select("id")
    .single();
  if (error || !created) throw new Error(error?.message ?? "artist insert failed");
  const same = (taken ?? []).filter((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (same.length) {
    await db.from("public_art_artist_matches").insert(same.map((a) => ({ artist_id: created.id, candidate_artist_id: a.id, reason: "Same name, from a community suggestion" })));
  }
  return created.id;
}

/** Indexed in search only with a title, a named artist and two of year, materials, size, place. */
function indexable(w: { title_kind: string; year_start: number | null; materials: string | null; dimensions: string | null }, hasArtist: boolean) {
  const extras = [w.year_start != null, !!w.materials, !!w.dimensions, true].filter(Boolean).length;
  return w.title_kind === "given" && hasArtist && extras >= 2;
}

async function createWork(db: ReturnType<typeof createAdminClient>, s: Suggestion): Promise<string> {
  if (s.lat == null || s.lng == null) throw new Error("A new work needs a pin on the map. Add the location to the suggestion first.");
  const country = s.country_code ?? "NZ";
  const { data: areas } = await db.from("geo_areas").select("id, lat, lng").eq("country_code", country).eq("has_page", true).not("lat", "is", null).limit(5000);
  const here = { lat: s.lat, lng: s.lng };
  const page = (areas ?? []).map((a) => ({ ...a, m: metresBetween(here, { lat: a.lat!, lng: a.lng! }) })).sort((a, b) => a.m - b.m)[0];
  if (!page) throw new Error("No place to put it in.");
  const type = s.type_slug ?? "other";
  const { data: label } = await db.from("public_art_type_labels").select("label").eq("type_slug", type).eq("lang", "en").is("country_code", null).maybeSingle();
  const titleDisplay = s.title ?? `Untitled ${(label?.label ?? "work").toLowerCase()}`;
  const base = slugify([s.title ?? titleDisplay, s.artist].filter(Boolean).join(" ")) || "work";
  const { data: taken } = await db.from("public_artworks").select("slug").eq("page_area_id", page.id).like("slug", `${base}%`);
  const slugs = new Set((taken ?? []).map((w) => w.slug));
  let slug = base;
  for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;
  const row = { title_kind: s.title ? "given" : "none", year_start: s.year, materials: s.materials, dimensions: null };
  const { data: work, error } = await db
    .from("public_artworks")
    .insert({
      country_code: country, area_id: page.id, page_area_id: page.id, slug,
      title: s.title, title_kind: row.title_kind, title_display: titleDisplay, type_slug: type,
      year_start: s.year, year_end: s.year, materials: s.materials,
      lat: s.lat, lng: s.lng, location_precision: "exact",
      is_published: true, is_indexable: indexable(row, !!s.artist),
    })
    .select("id")
    .single();
  if (error || !work) throw new Error(error?.message ?? "work insert failed");
  if (s.artist) {
    const artistId = await artistFor(db, s.artist);
    await db.from("public_artwork_artists").insert({ artwork_id: work.id, artist_id: artistId, position: 0, role: "artist", name_as_credited: s.artist });
  }
  return work.id;
}

async function applyEdits(db: ReturnType<typeof createAdminClient>, s: Suggestion, apply: Set<string>): Promise<string[]> {
  const id = s.artwork_id!;
  const patch: Record<string, unknown> = {};
  const done: string[] = [];
  if (apply.has("title") && s.title) { patch.title = s.title; patch.title_display = s.title; patch.title_kind = "given"; done.push("title"); }
  if (apply.has("type") && s.type_slug) { patch.type_slug = s.type_slug; done.push("type"); }
  if (apply.has("year") && s.year != null) { patch.year_start = s.year; patch.year_end = s.year; patch.year_circa = false; done.push("year"); }
  if (apply.has("materials") && s.materials) { patch.materials = s.materials; done.push("materials"); }
  if (apply.has("location") && s.lat != null && s.lng != null) { patch.lat = s.lat; patch.lng = s.lng; patch.location_precision = "exact"; done.push("location"); }
  if (apply.has("artist") && s.artist) {
    await db.from("public_artwork_artists").delete().eq("artwork_id", id);
    const names = s.artist.split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);
    for (const [position, name] of names.entries()) {
      const artistId = await artistFor(db, name);
      await db.from("public_artwork_artists").insert({ artwork_id: id, artist_id: artistId, position, role: "artist", name_as_credited: name });
    }
    done.push("artist");
  }
  if (Object.keys(patch).length) {
    const { error } = await db.from("public_artworks").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
  }
  // Keep the search rule up to date with the new facts.
  const { data: w } = await db.from("public_artworks").select("title_kind, year_start, materials, dimensions, public_artwork_artists(artist_id)").eq("id", id).single();
  if (w) await db.from("public_artworks").update({ is_indexable: indexable(w, (w.public_artwork_artists ?? []).length > 0) }).eq("id", id);
  return done;
}

async function publishPhoto(db: ReturnType<typeof createAdminClient>, s: Suggestion, artworkId: string) {
  if (!s.photo_path || !s.photo_licence_given || !s.submitter_name) throw new Error("This photo has no credit or permission, so it can't be published.");
  const { data: file, error } = await db.storage.from("public-art-suggestions").download(s.photo_path);
  if (error || !file) throw new Error(error?.message ?? "photo download failed");
  const path = `works/${artworkId}/${randomUUID()}.webp`;
  const up = await db.storage.from("public-art-media").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: "image/webp", cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  const { count } = await db.from("public_artwork_media").select("id", { count: "exact", head: true }).eq("artwork_id", artworkId);
  const { data: src } = await db.from("public_art_sources").select("id").eq("slug", "community").maybeSingle();
  const { error: insErr } = await db.from("public_artwork_media").insert({
    artwork_id: artworkId,
    storage_path: path,
    photographer: s.submitter_name,
    rights_holder: s.submitter_name,
    licence: "Shown with the photographer’s permission",
    source_id: src?.id ?? null,
    permission: "granted",
    permission_note: `Suggestion ${s.id}, ${s.created_at.slice(0, 10)}: ticked “I took this photo, and Patronage may show it with my name. I keep the copyright.”`,
    visibility: "public",
    position: count ?? 0,
  });
  if (insErr) throw new Error(insErr.message);
}

export async function acceptSuggestion(form: FormData) {
  const me = await reviewer();
  const id = String(form.get("id") ?? "");
  const apply = new Set(form.getAll("apply").map(String));
  const withPhoto = form.get("photo") === "1";
  const db = createAdminClient();
  const { data } = await db.from("public_art_suggestions").select("*").eq("id", id).maybeSingle();
  const s = data as Suggestion | null;
  if (!s || s.status !== "new") back("That suggestion has already been reviewed.");
  try {
    let artworkId = s!.artwork_id;
    let fields: string[] = [];
    if (!artworkId) {
      artworkId = await createWork(db, s!);
      fields = ["title", "artist", "type", "year", "materials", "location"].filter((f) => f !== "location" || s!.lat != null);
    } else {
      fields = await applyEdits(db, s!, apply);
    }
    if (withPhoto) await publishPhoto(db, s!, artworkId);
    if (fields.length || !s!.artwork_id) {
      const { data: src } = await db.from("public_art_sources").select("id").eq("slug", "community").single();
      await db.from("public_artwork_source_links").upsert(
        { artwork_id: artworkId, source_id: src!.id, external_id: `suggestion:${s!.id}`, url: s!.source_url, retrieved_at: new Date().toISOString().slice(0, 10), fields },
        { onConflict: "source_id,external_id" },
      );
    }
    await db.from("public_art_suggestions").update({ status: "accepted", reviewed_by: me, reviewed_at: new Date().toISOString(), artwork_id: artworkId }).eq("id", id);
    if (!s!.artwork_id) await db.rpc("refresh_public_art_counts");
  } catch (e) {
    back(e instanceof Error ? e.message : "Couldn't accept it.");
  }
  updateTag("public-art"); // the change shows at once on the public pages
  revalidatePath("/admin/public-art");
  back();
}

export async function closeSuggestion(form: FormData) {
  const me = await reviewer();
  const id = String(form.get("id") ?? "");
  const status = form.get("status") === "duplicate" ? "duplicate" : "dismissed";
  const db = createAdminClient();
  const { data: s } = await db.from("public_art_suggestions").select("photo_path, status").eq("id", id).maybeSingle();
  if (!s || s.status !== "new") back("That suggestion has already been reviewed.");
  await db.from("public_art_suggestions").update({ status, reviewed_by: me, reviewed_at: new Date().toISOString() }).eq("id", id);
  // A photo that won't be used doesn't need keeping.
  if (s!.photo_path) {
    await db.storage.from("public-art-suggestions").remove([s!.photo_path]);
    await db.from("public_art_suggestions").update({ photo_path: null }).eq("id", id);
  }
  revalidatePath("/admin/public-art");
  back();
}
