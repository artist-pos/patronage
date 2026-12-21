// Loads data/import/{places,works}.json into the migration 240 registry tables.
// Dry run by default: builds every row, checks it against the migration's rules and the live regions, cities
// and profiles, and prints what it would write. Needs nothing from migration 240 to dry-run.
// Pass --apply to write (migration 240 must be run first; .env.local must have the service role key).
//
//   node prototypes/culture-mode/tools/load-public-art.mjs           # dry run
//   node prototypes/culture-mode/tools/load-public-art.mjs --apply   # write
//
// Re-runnable:
// - Areas upsert on (country, parent, slug); sources and artists on slug.
// - Works are found again through their link to the internal "patronage-nz-merge" source (external_id =
//   legacy id), so a re-run updates them. A loaded work keeps its slug and page area: published addresses
//   never change.
// - A work's artist credits and source links are replaced on each run.
// - Artist matches are only added, never reset, so admin reviews survive.
//
// Place tree: region → district → town (one node per place in places.json) → suburb. A town that straddles
// a boundary hangs off its home district (the one places.json gives). District-level places ("works outside
// towns") are the district node itself, with a page.
//
// Artists: a distinctive name (two or more words, six or more letters: "Paul Dibble") is one artist across the
// country. A short or one-word name ("Mr. G", "Spike", initials) is one artist only within one district; the same
// name in another district is another artist, with a pending match to the first. A name that matches one
// Patronage profile becomes a pending match too; nothing links to a profile until it is confirmed.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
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
const write = async (method, q, body, prefer = "return=representation") => {
  const r = await fetch(`${BASE}/${q}`, { method, headers: { ...H, Prefer: prefer }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`${method} ${q}: ${r.status} ${await r.text()}`);
  return prefer.includes("return=representation") ? r.json() : null;
};
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const slug = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const majority = (xs) => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; };
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const places = JSON.parse(readFileSync(join(DATA, "places.json"), "utf8"));
const works = JSON.parse(readFileSync(join(DATA, "works.json"), "utf8"));
const raw = JSON.parse(readFileSync(join(HERE, "../data/nz-public-art.json"), "utf8")).artworks;
const rawById = new Map(raw.map((r) => [r.id, r]));

// ── Live reference data (read-only) ──
const regions = await get("regions?select=id,slug,name");
const cities = await get("cities?select=id,slug");
const profiles = await getAll("profiles?select=id,full_name,role&full_name=not.is.null");
const regionBySlug = new Map(regions.map((r) => [r.slug, r.id]));
const regionId = (name) => regionBySlug.get(slug(name.replace(/ Region$/, ""))) || null;
const cityBySlug = new Map(cities.map((c) => [c.slug, c.id]));
const profilesByName = new Map();
for (const p of profiles.filter((p) => ["artist", "partner", "owner"].includes(p.role))) { const k = norm(p.full_name); profilesByName.set(k, [...(profilesByName.get(k) || []), p.id]); }
const profileFor = (name) => { const ids = profilesByName.get(norm(name)); return ids && ids.length === 1 ? ids[0] : null; };

// ── Place tree ──
// Nodes are keyed locally ("r:", "d:", "p:", "s:"). A district-level place shares its district's node.
const nodes = new Map();
const addNode = (key, n) => { if (!nodes.has(key)) nodes.set(key, { key, pts: [], ...n }); return nodes.get(key); };
const shortDistrict = (d) => d.replace(/ (District|City)$/, "");
const placeBySlug = new Map(places.map((p) => [p.slug, p]));

for (const r of new Set(works.map((w) => w.region))) addNode(`r:${r}`, { parent: null, kind: "region", slug: slug(r), name: r, has_page: false, region_id: regionId(r) });
const districtRegions = new Map();
for (const w of works) if (w.district) districtRegions.set(w.district, [...(districtRegions.get(w.district) || []), w.region]);
for (const [d, rs] of districtRegions) addNode(`d:${d}`, { parent: `r:${majority(rs)}`, kind: "district", slug: slug(shortDistrict(d)), name: d, has_page: false });
for (const p of places) {
  if (p.kind === "district" && nodes.has(`d:${p.district}`)) {
    // A page that had to be told apart from a town of the same name keeps that name ("Auckland Region").
    const n = nodes.get(`d:${p.district}`);
    Object.assign(n, { slug: p.slug, has_page: true, lat: p.lat, lng: p.lng, name: / Region$/.test(p.name) ? p.name : n.name });
    nodes.set(`p:${p.slug}`, nodes.get(`d:${p.district}`));
  } else {
    addNode(`p:${p.slug}`, { parent: p.district && nodes.has(`d:${p.district}`) ? `d:${p.district}` : `r:${p.region}`, kind: p.kind, slug: p.slug, name: p.name, has_page: true, lat: p.lat, lng: p.lng, city_id: cityBySlug.get(p.slug) || null });
  }
}
const areaKeyFor = (w) => {
  if (w.suburb) return `s:${w.place_slug}|${slug(w.suburb)}`;
  if (w.locality) return `p:${w.place_slug}`;
  return w.district ? `d:${w.district}` : `r:${w.region}`;
};
for (const w of works) {
  check(placeBySlug.has(w.place_slug), `${w.legacy_id}: place ${w.place_slug} missing`);
  if (w.suburb) addNode(`s:${w.place_slug}|${slug(w.suburb)}`, { parent: `p:${w.place_slug}`, kind: "suburb", slug: slug(w.suburb), name: w.suburb, has_page: false });
  for (const k of new Set([areaKeyFor(w), w.district && `d:${w.district}`, `r:${w.region}`].filter(Boolean))) nodes.get(k).pts.push([w.lat, w.lng]);
}
const uniqueNodes = [...new Set(nodes.values())];
const parentNode = (n) => (n.parent ? nodes.get(n.parent) : null);
for (const n of uniqueNodes) {
  if (n.lat == null && n.pts.length) { n.lat = +mean(n.pts.map((p) => p[0])).toFixed(6); n.lng = +mean(n.pts.map((p) => p[1])).toFixed(6); }
  n.depth = 1; for (let p = parentNode(n); p; p = parentNode(p)) n.depth++;
  check(SLUG_RE.test(n.slug), `area slug "${n.slug}" (${n.name}) is not a valid slug`);
}
const seen = new Set();
for (const n of uniqueNodes) { const k = `${parentNode(n)?.key || ""}|${n.slug}`; check(!seen.has(k), `two areas share parent and slug: ${k}`); seen.add(k); }
const pageSlugs = new Set();
for (const n of uniqueNodes.filter((n) => n.has_page)) { check(!pageSlugs.has(n.slug), `two page areas share slug ${n.slug}`); pageSlugs.add(n.slug); }

// ── Types and status ──
const TYPE = { pou: "carved-post" };
const TYPES = new Set(["sculpture", "carving", "mural", "statue", "memorial", "carved-post", "mosaic", "fountain", "window", "painted-box", "other"]);
const STATUS = { standing: "installed" };
const STATUSES = new Set(["installed", "partly-visible", "in-progress", "covered", "relocated", "removed", "in-storage", "destroyed", "lost", "private"]);

// ── Sources ──
const INTERNAL = { slug: "patronage-nz-merge", name: "Patronage NZ public art merge", country_code: "NZ", licence: "Internal", licence_url: null, use: "internal", rank: 90 };
const sourceDefs = new Map([[INTERNAL.slug, INTERNAL]]);
for (const w of works) for (const s of w.sources) {
  const k = slug(s.name);
  if (sourceDefs.has(k)) continue;
  const worldwide = ["Wikidata", "OpenStreetMap"].includes(s.name);
  const rank = /Council|Trust|Waka Kotahi/.test(s.name) ? 10 : s.name === "Wikidata" ? 30 : s.name === "OpenStreetMap" ? 40 : 50;
  sourceDefs.set(k, { slug: k, name: s.name, country_code: worldwide ? null : "NZ", licence: s.licence, licence_url: s.licence_url, use: s.is_open ? "full" : "facts", rank });
}
// The source's own ID: a ref from the raw merged record, else the URL when it names one record, else ours.
const urlUse = new Map();
for (const w of works) for (const s of w.sources) if (s.url) { const k = `${s.name}|${s.url}`; urlUse.set(k, (urlUse.get(k) || 0) + 1); }
const refFor = (w, s) => {
  for (const id of [w.legacy_id, ...w.merged_from]) {
    const hit = rawById.get(id)?.sources?.find((r) => r.name === s.name && r.ref && (!s.url || r.url === s.url));
    if (hit) return hit.ref;
  }
  return null;
};
const linkSeen = new Set();
const linksFor = (w) => {
  // A few merged records list their own id in merged_from; skip it.
  const out = [w.legacy_id, ...new Set(w.merged_from.filter((id) => id !== w.legacy_id))].map((id) => ({ source: INTERNAL.slug, external_id: id, url: null }));
  for (const s of w.sources) {
    const url = s.url && /^https?:\/\//.test(s.url) ? s.url : null;
    let ext = refFor(w, s) || (url && urlUse.get(`${s.name}|${s.url}`) === 1 ? url.replace(/^https?:\/\/(www\.)?/, "") : null) || `patronage:${w.legacy_id}`;
    if (linkSeen.has(`${slug(s.name)}|${ext}`)) ext = `patronage:${w.legacy_id}`;
    out.push({ source: slug(s.name), external_id: ext, url });
  }
  for (const l of out) { const k = `${l.source}|${l.external_id}`; check(!linkSeen.has(k), `source link ${k} used twice`); linkSeen.add(k); }
  return out;
};
const workLinks = new Map(works.map((w) => [w.legacy_id, linksFor(w)]));

// ── Artists ──
const COLLECTIVE = /\b(collective|students|school|community|group|trust|club|council|ltd|limited|kura|college|crew|society|association|rubble)\b|&| and |^company$/i;
const STUDIO = /\b(studios?|design|architects?|company)\b/i;
const distinctive = (n) => n.split(" ").length >= 2 && n.replace(/ /g, "").length >= 6;
const groupDistrict = (name, w) => (distinctive(norm(name)) ? "" : w.district || w.region);
const groupKey = (name, w) => `${norm(name)}|${groupDistrict(name, w)}`;
const groups = new Map(); // "norm name|district" → { n, district, names[] }; district is "" for a distinctive name
for (const w of works) for (const name of w.artists) {
  const k = groupKey(name, w);
  if (!groups.has(k)) groups.set(k, { n: norm(name), district: groupDistrict(name, w), names: [] });
  groups.get(k).names.push(name);
}
const artistSlugs = new Set();
const byName = new Map();
const artistRows = [];
for (const g of [...groups.values()].sort((a, b) => a.n.localeCompare(b.n) || a.district.localeCompare(b.district))) {
  const name = majority(g.names);
  const base = slug(name) || "artist";
  let s = byName.has(g.n) ? `${base}-${slug(shortDistrict(g.district))}` : base;
  for (let i = 2; artistSlugs.has(s); i++) s = `${base}-${i}`;
  artistSlugs.add(s);
  const kind = /^unknown/i.test(name) ? "unknown" : /^company$/i.test(name) ? "collective" : STUDIO.test(name) ? "studio" : COLLECTIVE.test(name) ? "collective" : "person";
  const words = name.trim().split(/\s+/);
  const name_sort = kind === "person" && words.length > 1 ? `${words.at(-1)}, ${words.slice(0, -1).join(" ")}` : name;
  g.slug = s;
  artistRows.push({ slug: s, name, name_sort, kind });
  byName.set(g.n, [...(byName.get(g.n) || []), g]);
}
const matchDefs = [];
for (const gs of byName.values()) {
  for (const g of gs.slice(1)) matchDefs.push({ artist: g.slug, candidate_artist: gs[0].slug, reason: "Same name, another district" });
  const pid = profileFor(gs[0].names[0]);
  if (pid) for (const g of gs) matchDefs.push({ artist: g.slug, candidate_profile_id: pid, reason: "Same name as a Patronage profile" });
}

// ── Works ──
const workRow = (w) => {
  const type = TYPE[w.type] || w.type;
  const status = STATUS[w.status] || w.status;
  check(TYPES.has(type), `${w.legacy_id}: unknown type ${type}`);
  check(STATUSES.has(status), `${w.legacy_id}: unknown status ${status}`);
  check(SLUG_RE.test(w.slug), `${w.legacy_id}: bad slug ${w.slug}`);
  check(w.lat != null && w.lng != null, `${w.legacy_id}: no point`);
  return {
    country_code: "NZ",
    title: w.title, title_lang: null, title_kind: w.title_kind, title_display: w.title_display,
    type_slug: type, type_raw: w.type_raw, year_start: w.year, year_end: w.year, year_circa: false,
    materials: w.materials, dimensions: w.dimensions, status, status_raw: w.status_raw, status_recorded: w.status_recorded,
    lat: w.lat, lng: w.lng, location_precision: w.location_approximate ? "locality" : "exact",
    wikidata: w.wikidata && /^Q[0-9]+$/.test(w.wikidata) ? w.wikidata : null,
    is_indexable: w.is_indexable, is_published: w.is_published, hidden_reason: w.hidden_reason,
  };
};
const workRows = new Map(works.map((w) => [w.legacy_id, workRow(w)]));
const workSlugSeen = new Set();
for (const w of works) { const k = `${w.place_slug}|${w.slug}`; check(!workSlugSeen.has(k), `two works share address ${k}`); workSlugSeen.add(k); }

const count = (f) => uniqueNodes.filter(f).length;
console.log({
  mode: APPLY ? "APPLY" : "dry run",
  areas: { total: uniqueNodes.length, regions: count((n) => n.kind === "region"), districts: count((n) => n.kind === "district"), townPages: count((n) => n.has_page && n.kind !== "district"), districtPages: count((n) => n.has_page && n.kind === "district"), suburbs: count((n) => n.kind === "suburb"), maxDepth: Math.max(...uniqueNodes.map((n) => n.depth)) },
  regionsNotMatched: uniqueNodes.filter((n) => n.kind === "region" && !n.region_id).map((n) => n.name),
  townsBridgedToCities: count((n) => n.city_id),
  works: works.length, published: works.filter((w) => w.is_published).length,
  worksAreaSuburb: works.filter((w) => w.suburb).length, worksAreaDistrictOrRegion: works.filter((w) => !w.suburb && !w.locality).length,
  locationPrecision: { exact: works.filter((w) => !w.location_approximate).length, locality: works.filter((w) => w.location_approximate).length },
  sources: sourceDefs.size, sourceLinks: [...workLinks.values()].reduce((n, l) => n + l.length, 0),
  sourceLinksWithSourcesOwnId: [...workLinks.values()].flat().filter((l) => l.source !== INTERNAL.slug && !l.external_id.startsWith("patronage:")).length,
  credits: works.reduce((n, w) => n + w.artists.length, 0), artists: artistRows.length,
  pendingMatches: { sameNameOtherDistrict: matchDefs.filter((m) => m.candidate_artist).length, profiles: matchDefs.filter((m) => m.candidate_profile_id).length },
  problems: problems.length,
});
if (problems.length) { console.error("Problems (nothing is written while any remain):", problems.slice(0, 40)); process.exit(1); }
console.log("names matching a profile (pending review, not linked):", [...new Set(matchDefs.filter((m) => m.candidate_profile_id).map((m) => artistRows.find((a) => a.slug === m.artist).name))]);
if (!APPLY) { console.log("Dry run only. Nothing written. Re-run with --apply."); process.exit(0); }

// ── Write: areas, top down ──
const areaId = new Map(); // node key → id
for (let depth = 1; depth <= Math.max(...uniqueNodes.map((n) => n.depth)); depth++) {
  const level = uniqueNodes.filter((n) => n.depth === depth);
  const byParentSlug = new Map(level.map((n) => [`${parentNode(n) ? areaId.get(parentNode(n).key) : ""}|${n.slug}`, n]));
  const rows = level.map((n) => ({
    country_code: "NZ", parent_id: parentNode(n) ? areaId.get(parentNode(n).key) : null, kind: n.kind, slug: n.slug,
    names: { en: n.name }, has_page: n.has_page, lat: n.lat ?? null, lng: n.lng ?? null,
    region_id: n.region_id || null, city_id: n.city_id || null,
  }));
  for (const batch of chunks(rows, 300)) {
    for (const r of await write("POST", "geo_areas?on_conflict=country_code,parent_id,slug", batch, "resolution=merge-duplicates,return=representation")) {
      areaId.set(byParentSlug.get(`${r.parent_id || ""}|${r.slug}`).key, r.id);
    }
  }
}
console.log("areas written", areaId.size);
const idOf = (key) => areaId.get(nodes.get(key).key);

// ── Sources ──
const sourceId = new Map();
for (const r of await write("POST", "public_art_sources?on_conflict=slug", [...sourceDefs.values()], "resolution=merge-duplicates,return=representation")) sourceId.set(r.slug, r.id);

// ── Works: find loaded ones through the internal source; keep their slug and page area ──
const priorWorks = new Map((await getAll("public_artworks?select=id,slug,page_area_id")).map((w) => [w.id, w]));
const prior = new Map();
for (const l of await getAll(`public_artwork_source_links?select=external_id,artwork_id&source_id=eq.${sourceId.get(INTERNAL.slug)}`)) if (priorWorks.has(l.artwork_id)) prior.set(l.external_id, priorWorks.get(l.artwork_id));
const workId = new Map();
let updated = 0;
const rows = works.map((w) => {
  const p = prior.get(w.legacy_id) || w.merged_from.map((id) => prior.get(id)).find(Boolean);
  if (p) updated++;
  const id = p?.id || randomUUID();
  workId.set(w.legacy_id, id);
  return { id, ...workRows.get(w.legacy_id), area_id: idOf(areaKeyFor(w)), page_area_id: p?.page_area_id || idOf(`p:${w.place_slug}`), slug: p?.slug || w.slug };
});
for (const batch of chunks(rows, 300)) await write("POST", "public_artworks?on_conflict=id", batch, "resolution=merge-duplicates,return=minimal");
console.log("works written", rows.length, "of which updated", updated);

// ── Artists and matches ──
const artistId = new Map();
for (const batch of chunks(artistRows, 500)) for (const r of await write("POST", "public_art_artists?on_conflict=slug", batch, "resolution=merge-duplicates,return=representation")) artistId.set(r.slug, r.id);
const matchRows = matchDefs.map((m) => ({ artist_id: artistId.get(m.artist), candidate_artist_id: m.candidate_artist ? artistId.get(m.candidate_artist) : null, candidate_profile_id: m.candidate_profile_id || null, reason: m.reason }));
for (const batch of chunks(matchRows, 500)) await write("POST", "public_art_artist_matches?on_conflict=artist_id,candidate_artist_id,candidate_profile_id", batch, "resolution=ignore-duplicates,return=minimal");
console.log("artists written", artistId.size, "matches", matchRows.length);

// ── Credits and source links, replaced per work ──
const today = new Date().toISOString().slice(0, 10);
for (const batch of chunks(works, 300)) {
  const ids = batch.map((w) => workId.get(w.legacy_id));
  await write("DELETE", `public_artwork_artists?artwork_id=in.(${ids.join(",")})`, null, "return=minimal");
  await write("DELETE", `public_artwork_source_links?artwork_id=in.(${ids.join(",")})`, null, "return=minimal");
  const credits = batch.flatMap((w) => {
    const used = new Set();
    return w.artists
      .map((name, position) => ({ artwork_id: workId.get(w.legacy_id), artist_id: artistId.get(groups.get(groupKey(name, w)).slug), position, role: "artist", name_as_credited: name }))
      .filter((c) => !used.has(c.artist_id) && used.add(c.artist_id));
  });
  const links = batch.flatMap((w) => workLinks.get(w.legacy_id).map((l) => ({ artwork_id: workId.get(w.legacy_id), source_id: sourceId.get(l.source), external_id: l.external_id, url: l.url, retrieved_at: today })));
  if (credits.length) await write("POST", "public_artwork_artists", credits, "return=minimal");
  await write("POST", "public_artwork_source_links", links, "return=minimal");
}
await write("PATCH", `public_art_sources?slug=in.(${[...sourceId.keys()].join(",")})`, { last_imported_at: new Date().toISOString() }, "return=minimal");
await write("POST", "rpc/refresh_public_art_counts", {}, "return=minimal");
console.log("credits, source links and area counts written");
