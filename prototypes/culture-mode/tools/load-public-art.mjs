// Loads data/import/{places,works}.json into the migration 240 tables.
// Dry run by default: checks every row against the live regions, cities and profiles and prints what it
// would write. Pass --apply to write. Needs migration 240 run first, and .env.local with the service role key.
//
//   node prototypes/culture-mode/tools/load-public-art.mjs           # dry run
//   node prototypes/culture-mode/tools/load-public-art.mjs --apply   # write
//
// Re-runnable: places upsert on (country_slug, slug), works on legacy_id; a work's artists and sources are
// replaced on each run. Slugs of works already in the database are kept, because published addresses
// never change.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const APPLY = process.argv.includes("--apply");
const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, "../data/import");
const env = Object.fromEntries(readFileSync(join(HERE, "../../../.env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const BASE = `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1`;
const H = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" };
const get = async (q) => { const r = await fetch(`${BASE}/${q}`, { headers: H }); if (!r.ok) throw new Error(`${q}: ${r.status} ${await r.text()}`); return r.json(); };
const getAll = async (q) => { const out = []; for (let from = 0; ; from += 1000) { const r = await fetch(`${BASE}/${q}`, { headers: { ...H, Range: `${from}-${from + 999}` } }); if (!r.ok) throw new Error(`${q}: ${r.status} ${await r.text()}`); const page = await r.json(); out.push(...page); if (page.length < 1000) return out; } };
const write = async (method, q, body, prefer) => { const r = await fetch(`${BASE}/${q}`, { method, headers: { ...H, Prefer: prefer || "return=representation" }, body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw new Error(`${method} ${q}: ${r.status} ${await r.text()}`); return r.status === 204 ? null : r.json(); };
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const slug = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const places = JSON.parse(readFileSync(join(DATA, "places.json"), "utf8"));
const works = JSON.parse(readFileSync(join(DATA, "works.json"), "utf8"));

// Live reference data.
const regions = await get("regions?select=id,slug,name");
const cities = await get("cities?select=id,slug");
const profiles = await getAll("profiles?select=id,full_name,role&full_name=not.is.null");
const regionBySlug = new Map(regions.map((r) => [r.slug, r.id]));
const regionId = (name) => (name ? regionBySlug.get(slug(name.replace(/ Region$/, ""))) || null : null);
const cityBySlug = new Map(cities.map((c) => [c.slug, c.id]));
// Profiles match by full name only when exactly one artist or partner profile has that name.
const nameCount = new Map();
for (const p of profiles.filter((p) => ["artist", "partner", "owner"].includes(p.role))) { const k = norm(p.full_name); nameCount.set(k, [...(nameCount.get(k) || []), p.id]); }
const profileFor = (name) => { const ids = nameCount.get(norm(name)); return ids && ids.length === 1 ? ids[0] : null; };

const missingRegions = [...new Set(places.filter((p) => p.region && !regionId(p.region)).map((p) => p.region))];
const linkedArtists = works.flatMap((w) => w.artists).filter((n) => profileFor(n));
console.log({
  mode: APPLY ? "APPLY" : "dry run", places: places.length, works: works.length, published: works.filter((w) => w.is_published).length,
  placesMatchingACity: places.filter((p) => cityBySlug.has(p.slug)).length, regionsNotMatched: missingRegions,
  artistCreditsLinkedToProfiles: linkedArtists.length, distinctLinkedArtists: [...new Set(linkedArtists.map(norm))].length,
  sources: works.reduce((n, w) => n + w.sources.length, 0),
});
if (missingRegions.length) console.warn("These regions have no match in public.regions; their places load with region_id null:", missingRegions);
console.log("artist names that would link to a profile:", [...new Set(linkedArtists)]);
if (!APPLY) { console.log("Dry run only. Nothing written. Re-run with --apply."); process.exit(0); }

// ── Places ──
const placeRows = places.map((p) => ({ country_code: "NZ", country_slug: "new-zealand", slug: p.slug, name: p.name, kind: p.kind, region_id: regionId(p.region), district: p.district, city_id: cityBySlug.get(p.slug) || null, lat: p.lat, lng: p.lng }));
const placeIds = new Map();
for (const batch of chunks(placeRows, 200)) for (const r of await write("POST", "public_art_places?on_conflict=country_slug,slug", batch, "resolution=merge-duplicates,return=representation")) placeIds.set(r.slug, r.id);
console.log("places written", placeIds.size);

// ── Works ── keep the slug of any work already loaded.
const existing = new Map((await getAll("public_artworks?select=id,legacy_id,slug,place_id")).map((w) => [w.legacy_id, w]));
const workRows = works.map((w) => {
  const prior = existing.get(w.legacy_id);
  return {
    legacy_id: w.legacy_id, merged_from: w.merged_from, place_id: prior?.place_id || placeIds.get(w.place_slug), slug: prior?.slug || w.slug,
    title: w.title, title_kind: w.title_kind, title_display: w.title_display, type: w.type, type_raw: w.type_raw, year: w.year,
    materials: w.materials, dimensions: w.dimensions, status: w.status, status_raw: w.status_raw, status_recorded: w.status_recorded,
    country_code: "NZ", region_id: regionId(w.region), district: w.district, locality: w.locality, suburb: w.suburb,
    lat: w.lat, lng: w.lng, location_approximate: w.location_approximate, wikidata: w.wikidata,
    is_indexable: w.is_indexable, is_published: w.is_published, hidden_reason: w.hidden_reason,
  };
});
const workIds = new Map();
for (const batch of chunks(workRows, 300)) for (const r of await write("POST", "public_artworks?on_conflict=legacy_id", batch, "resolution=merge-duplicates,return=representation")) workIds.set(r.legacy_id, r.id);
console.log("works written", workIds.size);

// ── Artists and sources, replaced per work ──
for (const batch of chunks(works, 300)) {
  const ids = batch.map((w) => workIds.get(w.legacy_id)).filter(Boolean);
  await write("DELETE", `public_artwork_artists?artwork_id=in.(${ids.join(",")})`, null, "return=minimal");
  await write("DELETE", `public_artwork_sources?artwork_id=in.(${ids.join(",")})`, null, "return=minimal");
  const artists = batch.flatMap((w) => w.artists.map((name, position) => ({ artwork_id: workIds.get(w.legacy_id), position, name, profile_id: profileFor(name) })));
  const sources = batch.flatMap((w) => w.sources.map((s) => ({ artwork_id: workIds.get(w.legacy_id), name: s.name, url: s.url && /^https?:\/\//.test(s.url) ? s.url : null, licence: s.licence, licence_url: s.licence_url, is_open: s.is_open })));
  if (artists.length) await write("POST", "public_artwork_artists", artists, "return=minimal");
  if (sources.length) await write("POST", "public_artwork_sources", sources, "return=minimal");
}
console.log("artists and sources written");
