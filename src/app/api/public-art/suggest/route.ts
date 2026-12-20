import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { isSubmittedTooFast } from "@/lib/form-timing";
import { isTorExit, recordBlocked } from "@/lib/bot-guard";
import { processImage } from "@/lib/image-processing";
import { HONEYPOT_FIELD } from "@/lib/honeypot";

/**
 * "Suggest a work": a new work, an edit or photo for one we have, or an artist's own work. From anyone,
 * signed in or not. Same guards as the community tips (honeypot, timing, Tor, rate limit, Turnstile).
 * A route handler rather than a server action, because a photo is bigger than a server action accepts.
 * The photo goes to the private public-art-suggestions bucket; nothing is public until an admin accepts it.
 */
const KINDS = new Set(["new", "correction", "own-work"]);
const MAX_PHOTO = 9 * 1024 * 1024;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const ok = () => NextResponse.json({ ok: true });

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Couldn’t read that. Please try again.");
  }
  const text = (k: string, max: number) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim().slice(0, max) : "";
  };

  // Bots that fill the hidden field or submit instantly get a quiet "thanks".
  if (text(HONEYPOT_FIELD, 500) || isSubmittedTooFast(Number(text("loaded_at", 20)) || undefined)) return ok();

  const kind = text("kind", 20);
  if (!KINDS.has(kind)) return fail("Choose what you’re sending.");
  const title = text("title", 200);
  const artist = text("artist", 200);
  const type = text("type", 40);
  const yearRaw = text("year", 4);
  const materials = text("materials", 300);
  const address = text("address", 300);
  const details = text("details", 2000);
  const sourceUrl = text("source_url", 500);
  const email = text("email", 254);
  const name = text("name", 120);
  const wantsPatron = text("patron", 1) === "1";
  const licenceGiven = text("photo_licence", 1) === "1";
  const lat = text("lat", 20) ? Number(text("lat", 20)) : null;
  const lng = text("lng", 20) ? Number(text("lng", 20)) : null;
  const year = yearRaw ? Number(yearRaw) : null;
  const workCode = text("work", 12);
  const photo = form.get("photo");
  const hasPhoto = photo instanceof Blob && photo.size > 0;

  if (year != null && (!Number.isInteger(year) || year < 1000 || year > new Date().getFullYear() + 1)) return fail("That year doesn’t look right.");
  if ((lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng!) || lng! < -180 || lng! > 180))) {
    return fail("That location doesn’t look right. Tap the map again.");
  }
  if (type && !/^[a-z0-9-]{1,40}$/.test(type)) return fail("Choose a type from the list.");
  if (sourceUrl) {
    try {
      const u = new URL(sourceUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("scheme");
    } catch {
      return fail("Please enter a link starting with https://, or leave it blank.");
    }
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Please enter a valid email address, or leave it blank.");
  if (wantsPatron && !email) return fail("Add your email so we can set up your patron account.");
  if (hasPhoto && (!licenceGiven || !name)) return fail("Tick the box to say you took the photo, and add your name for the credit.");
  if (hasPhoto && (photo as Blob).size > MAX_PHOTO) return fail("That photo is too big. Try a smaller one.");
  if (hasPhoto && !/^image\//.test((photo as Blob).type)) return fail("That file isn’t a photo.");

  const admin = createAdminClient();
  let artworkId: string | null = null;
  let countryCode = "NZ";
  if (workCode) {
    const { data: w } = await admin.from("public_artworks").select("id, country_code").eq("short_code", Number(workCode)).maybeSingle();
    if (!w) return fail("We couldn’t find that work. Please start again from its page.");
    artworkId = w.id;
    countryCode = w.country_code;
  }
  if (kind === "correction" && !artworkId) return fail("Choose the work this is about.");
  if (!artworkId && lat == null && !address) return fail("Show us where it is: tap the map, use your location, or type an address.");
  if (kind === "correction" && !hasPhoto && !details && !title && !artist && !type && year == null && !materials && lat == null && !sourceUrl) {
    return fail("Nothing has changed yet. Edit a field, add a photo, or tell us more.");
  }
  if (type) {
    const { data: t } = await admin.from("public_art_types").select("slug").eq("slug", type).maybeSingle();
    if (!t) return fail("Choose a type from the list.");
  }

  const ip = await getClientIp();
  if (await isTorExit(ip)) {
    await recordBlocked("form_blocked", { reason: "tor", form: "public_art_suggestion" });
    return ok();
  }
  if (!(await checkRateLimit(`public-art-suggest:${ip}`, 10, 3600))) {
    return fail("Too many suggestions from this network. Please try again later.", 429);
  }
  if (!(await verifyTurnstile(text("turnstile", 4000) || undefined, ip))) {
    return fail("Verification failed. Please refresh and try again.");
  }

  let photoPath: string | null = null;
  if (hasPhoto) {
    try {
      const processed = await processImage(Buffer.from(await (photo as Blob).arrayBuffer()), { maxWidth: 2400, quality: 85 });
      const path = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}.webp`;
      const { error } = await admin.storage.from("public-art-suggestions").upload(path, processed.data, { contentType: "image/webp" });
      if (error) throw new Error(error.message);
      photoPath = path;
    } catch (e) {
      console.error("public art suggestion photo failed:", e);
      return fail("Couldn’t save the photo. Please try again, or send it without one.", 500);
    }
  }

  let profileId: string | null = null;
  try {
    const { data: { user } } = await (await createClient()).auth.getUser();
    profileId = user?.id ?? null;
  } catch {
    profileId = null;
  }

  const { error } = await admin.from("public_art_suggestions").insert({
    kind,
    artwork_id: artworkId,
    country_code: countryCode,
    title: title || null,
    artist: artist || null,
    type_slug: type || null,
    year,
    materials: materials || null,
    lat,
    lng,
    address: address || null,
    details: details || null,
    source_url: sourceUrl || null,
    photo_path: photoPath,
    photo_licence_given: hasPhoto && licenceGiven,
    submitter_name: name || null,
    submitter_email: email || null,
    submitter_profile_id: profileId,
    wants_patron: wantsPatron,
  });
  if (error) {
    console.error("public art suggestion insert failed:", error.message);
    if (photoPath) await admin.storage.from("public-art-suggestions").remove([photoPath]);
    return fail("Couldn’t save your suggestion just now. Please try again.", 500);
  }
  return ok();
}
