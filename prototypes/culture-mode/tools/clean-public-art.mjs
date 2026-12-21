// Applies the validation fixes and writes import-ready data for migration 240.
//   1. Duplicates: merges sure ones (same title across sources; or untitled + same artist within 15 m across
//      sources), keeping every source and the merged ids. The rest go to a review list.
//   2. Address titles: a title that is only a street or place name is kept as the source wrote it, marked
//      title_kind 'place', and given a display title ("Mural on Welles Street").
//   3. Types: more raw labels mapped; plaques, boards and indoor works are kept but not published.
//   4. Statuses: status_recorded says whether any source gave one, so pages say "last recorded".
//   5. Small errors: impossible years cleared; stacked or low-precision points marked approximate.
//   6. Credits and fields (DATA-AUDIT.md): placeholder credits dropped, split pairs rejoined, one person's two
//      spellings on one work collapsed; quoted titles unquoted; "TBC"/"various" sizes cleared; stacked points and
//      unresolved duplicates kept out of search.
// Then recomputes places, addresses and indexability. Needs validation/placed.json and duplicates.json
// (run validate-public-art.mjs and assign-places.mjs first). Writes data/import/*.json.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const V = join(ROOT, "data/validation"), OUT = join(ROOT, "data/import");
mkdirSync(OUT, { recursive: true });
const RAW = JSON.parse(readFileSync(join(ROOT, "data/nz-public-art.json"), "utf8")).artworks;
const PLACED = new Map(JSON.parse(readFileSync(join(V, "placed.json"), "utf8")).map((w) => [w.id, w]));
const DUPES = JSON.parse(readFileSync(join(V, "duplicates.json"), "utf8"));

const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "");
// A bare type word ("Mural", "Pou") or "Untitled3" is no title either.
const blankTitle = (t) => !t || /^untitled(\b|\d)/i.test(t.trim()) || /^unknown\b/i.test(t.trim()) || /^(mural|sculpture|street art|pou)$/i.test(t.trim());
// Credits that aren't people: template values and GIS fields ("artist name", "Editor") and "Various"-type stand-ins.
const NOT_A_CREDIT = /^(artist name|editor|various|various artists|multiple artists|unknown|artist unknown|unknown others|anon|anonymous|n\/?a|\?)$/i;
// "Charles and Janine Williams" was split on "and" by the collectors; rejoin known pairs. Keyed on the lone first name,
// with the partner's credit and any stray credits that belong to the pair.
const PAIRS = {
  Charles: { joined: "Charles and Janine Williams", partner: /^Janine\b/, drop: /^(Janine\b.*|Charles Williams)$/ },
  John: { joined: "John and Jenny Skudder", partner: /^Jenny Skudder$/, drop: /^Jenny Skudder$/ },
  Roy: { joined: "Roy and Eva Harkness", partner: /^Eva Harkness$/, drop: /^Eva Harkness$/ },
  Joshua: { joined: "Joshua and Luke Findlater", partner: /^Luke Findlater$/, drop: /^Luke Findlater$/ },
};
// Two spellings of one person on one work ("Paul Walsh" / "Paul X. Walsh", "Wongi Wilson" / 'Wongi "Freak" Wilson'):
// compared without nicknames in quotes, aliases in brackets and single-letter initials; the fuller spelling is kept.
const personKey = (n) => norm(n.replace(/["“”'‘’][^"“”'‘’]+["“”'‘’]/g, " ").replace(/\([^)]*\)/g, " ").replace(/\b[a-z]\.\s*/gi, " ").replace(/^(dr|mr|mrs|ms)\.?\s+/i, ""));
const cleanArtists = (names) => {
  let list = names.map((n) => String(n).replace(/[\u200b\ufeff]/g, "").trim()).filter((n) => n && !NOT_A_CREDIT.test(n));
  for (const [first, p] of Object.entries(PAIRS)) {
    if (!list.includes(first) || !list.some((n) => n !== first && p.partner.test(n))) continue;
    list = list.filter((n) => !p.drop.test(n)).map((n) => (n === first ? p.joined : n));
  }
  const byKey = new Map();
  for (const n of list) { const k = personKey(n) || norm(n); const had = byKey.get(k); if (!had || n.length > had.length) byKey.set(k, n); }
  return list.filter((n) => byKey.get(personKey(n) || norm(n)) === n).filter((n, i, a) => a.indexOf(n) === i);
};
const OPEN = /CC0|CC BY 4|ODbL/;

// Which source wins a field when merging: councils and open data first, the archived compilation last.
const RANK = (name) => /Council|Waka Kotahi|Sculpture Trust/.test(name) ? 0 : name === "OpenStreetMap" ? 1 : name === "Wikidata" ? 2 : name === "publicart.nz" ? 3 : name === "NZ Outdoor Art" ? 9 : 5;
const bestRank = (a) => Math.min(...a.sources.map((s) => RANK(s.name)));

// ── 1. Duplicates ───────────────────────────────────────────────────────────
const byId = new Map(RAW.map((a) => [a.id, structuredClone(a)]));
const crossSource = (d) => !d.sameSource;
const sure = DUPES.filter((d) => crossSource(d) && (d.grade === "strong" || (d.grade === "probable" && d.m <= 15 && (blankTitle(byId.get(d.a).title) || blankTitle(byId.get(d.b).title)))));
const review = DUPES.filter((d) => !sure.includes(d));
// Union-find so chains (A=B, B=C) collapse to one record.
const parent = new Map();
const find = (x) => { while (parent.has(x) && parent.get(x) !== x) x = parent.get(x); return x; };
for (const d of sure) { const ra = find(d.a), rb = find(d.b); if (ra === rb) continue; const [keep, drop] = bestRank(byId.get(ra)) <= bestRank(byId.get(rb)) ? [ra, rb] : [rb, ra]; parent.set(drop, keep); parent.set(keep, keep); }
const groups = new Map();
for (const a of RAW) { const r = find(a.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(byId.get(a.id)); }
const merged = [];
for (const [keepId, members] of groups) {
  members.sort((x, y) => bestRank(x) - bestRank(y));
  const out = structuredClone(members[0]);
  out.mergedFrom = members.slice(1).map((m) => m.id);
  for (const m of members.slice(1)) {
    for (const f of ["year", "materials", "dimensions", "place", "status", "wikidata", "type"]) if (out[f] == null || out[f] === "") out[f] = m[f];
    if (blankTitle(out.title) && !blankTitle(m.title)) out.title = m.title;
    const names = new Set(out.artists.map(norm));
    for (const n of m.artists) if (!names.has(norm(n))) { out.artists.push(n); names.add(norm(n)); }
    const urls = new Set(out.sources.map((s) => s.name + "|" + s.url));
    for (const s of m.sources) if (!urls.has(s.name + "|" + s.url)) out.sources.push(s);
  }
  out.id = keepId;
  merged.push(out);
}

// ── 2. Address titles ───────────────────────────────────────────────────────
const placeNames = new Set([...PLACED.values()].flatMap((w) => [w.locality, w.suburb, w.place]).filter(Boolean).map((s) => s.toLowerCase()));
// The street word may carry a number or letter glued on, as NZ Outdoor Art's codes do: "Cross St6", "Mettam Dr a".
// "Place" only with a number: "Centre Place2" is a location code, "Spirit of Place" a title.
const STREET = /\b(st|rd|road|street|ave|avenue|lane|ln|pl|tce|terrace|drive|dr|cres|crescent|way|hwy|highway|quay|parade)(\.?\s*(\d+[a-z]?)?|\s+[a-z])$|\bplace\s*\d+[a-z]?$/i;
const STREET_SUFFIX = /\s*\d+[a-z]?$|(?<=\b(?:st|rd|road|street|ave|avenue|lane|ln|pl|place|tce|terrace|drive|dr|cres|crescent|way|hwy|highway|quay|parade))\s+[a-z]$/i;
// Te reo words that are both place names and the name of a kind of work; not treated as addresses.
const WORK_WORDS = new Set(["waharoa", "pouwhenua", "tomokanga", "pou"]);
const EXPAND = { st: "Street", rd: "Road", ave: "Avenue", ln: "Lane", pl: "Place", tce: "Terrace", dr: "Drive", cres: "Crescent", hwy: "Highway" };
// Only the two sources that name murals by where they are can have a bare place name as a stand-in title;
// elsewhere a place name is usually the artist's real title ("Parihaka").
const NAMES_BY_LOCATION = new Set(["NZ Outdoor Art", "Watch This Space"]);
const titleKind = (t, sources, quoted = false) => {
  if (blankTitle(t)) return "none";
  if (quoted) return "given"; // a source that puts a title in quotes means it as the title ("Robotic Rainbow Parade")
  const base = t.toLowerCase().replace(STREET_SUFFIX, "").trim();
  if (WORK_WORDS.has(base)) return "given";
  if (STREET.test(t)) return "place";
  return placeNames.has(base) && sources.every((s) => NAMES_BY_LOCATION.has(s.name)) ? "place" : "given";
};
const TYPE_NOUN = { mural: "Mural", sculpture: "Sculpture", statue: "Statue", "painted-box": "Painted box", pou: "Pou", mosaic: "Mosaic", window: "Window", memorial: "Memorial", fountain: "Fountain", other: "Artwork" };
const displayTitle = (t, kind, type) => {
  if (kind === "given") return t.trim();
  const noun = TYPE_NOUN[type] || "Artwork";
  if (kind === "none") return `Untitled ${noun.toLowerCase()}`;
  const where = t.trim().replace(STREET_SUFFIX, "").replace(/\b(St|Rd|Ave|Ln|Pl|Tce|Dr|Cres|Hwy)\b\.?/gi, (m) => EXPAND[m.toLowerCase().replace(".", "")] || m);
  return `${noun} on ${where}`.replace(/ on (\w+)$/, (m, w) => (STREET.test(t) ? m : ` in ${w}`));
};

// ── 3. Types ────────────────────────────────────────────────────────────────
const TYPE = [
  [/utility box|power box|cabinet|signal box/i, "painted-box"],
  [/pouwhenua|^pou\b|whakairo|carving|waharoa|tekoteko|tomokanga|palisade|gateway/i, "pou"],
  [/mural|graffiti|stencil|painting|street.?art|paste|crew production/i, "mural"], [/mosaic|tile/i, "mosaic"], [/window|stained/i, "window"],
  [/statue|bust/i, "statue"], [/memorial|monument|cenotaph/i, "memorial"], [/fountain|wishing well/i, "fountain"],
  [/sculpt|installation|big thing|small stuff|kinetic|relief|column|assemblage|^stone$|sundial|^pole$|ball.?clock|land.?art/i, "sculpture"],
];
const normType = (t, title) => { const s = t || ""; for (const [re, v] of TYPE) if (re.test(s)) return v; if (!t) for (const [re, v] of TYPE) if (re.test(title || "")) return v; return "other"; };
const HIDE = [[/plaque|inscription|information board|milestone/i, "not-artwork"], [/^indoor$|interior design|tapestry|drawing|baldacchino|flooring/i, "indoor"]];
const hiddenReason = (t, title) => { for (const [re, why] of HIDE) if (re.test(t || "")) return why; if (/\bmaquette\b|library|children's area/i.test(title || "") && !t) return "indoor"; return null; };

// ── 4. Statuses ─────────────────────────────────────────────────────────────
const STATUS = [[/destroy/i, "destroyed"], [/removed|gone|decommission/i, "removed"], [/storage/i, "in-storage"], [/lost|unknown/i, "lost"], [/covered|painted over/i, "covered"], [/private/i, "private"], [/partly/i, "partly-visible"], [/progress/i, "in-progress"]];
const normStatus = (s) => { if (!s) return "standing"; for (const [re, v] of STATUS) if (re.test(s)) return v; return "standing"; };

// ── 5. Small errors: coordinates and years ──────────────────────────────────
const pointCount = new Map();
for (const a of merged) { const k = `${a.lat},${a.lng}`; pointCount.set(k, (pointCount.get(k) || 0) + 1); }
const decimals = (v) => (String(v).split(".")[1] || "").length;

// ── Assemble works ──────────────────────────────────────────────────────────
const works = [], fixes = { yearsCleared: [], hidden: {}, approximate: 0, titleKinds: {} };
// Works in an open duplicate pair (same title, or one side untitled with the same artist) stay out of search until
// a person decides; numbered series ("Library Lane 1", "Library Lane 2") are separate works and don't count.
const numbered = (id) => /\d$/.test((byId.get(id)?.title || "").trim());
const unsureDuplicate = new Set(review.filter((d) => ["strong", "probable"].includes(d.grade) && !numbered(d.a) && !numbered(d.b)).flatMap((d) => [find(d.a), find(d.b)]));
const NO_SIZE = /^(tbc|tba|various|variable|unknown|n\/?a|-+|\?)$/i;
for (const m of merged) {
  // Wrapping quotation marks are the source's formatting, not part of the title.
  const a = { ...m, title: m.title ? m.title.trim().replace(/^["“]+([^"“”]*)["”]+$/, "$1").trim() : m.title };
  const p = PLACED.get(a.id);
  const type = normType(a.type, a.title);
  const kind = titleKind(a.title, a.sources, !!m.title && /^["“].*["”]$/.test(m.title.trim()));
  let year = a.year == null ? null : Number(a.year);
  if (year != null && !(year >= 1840 && year <= 2026)) { fixes.yearsCleared.push([a.id, a.title, a.year]); year = null; }
  const hide = hiddenReason(a.type, a.title);
  if (hide) fixes.hidden[hide] = (fixes.hidden[hide] || 0) + 1;
  const approximate = pointCount.get(`${a.lat},${a.lng}`) >= 3 || decimals(a.lat) < 4 || decimals(a.lng) < 4;
  if (approximate) fixes.approximate++;
  fixes.titleKinds[kind] = (fixes.titleKinds[kind] || 0) + 1;
  const artists = cleanArtists([...new Map(a.artists.map((n) => [norm(n), n.trim()])).values()].filter(Boolean));
  const dimensions = a.dimensions && !NO_SIZE.test(String(a.dimensions).trim()) ? a.dimensions : null;
  const stacked = pointCount.get(`${a.lat},${a.lng}`) >= 3;
  const indexable = !hide && kind === "given" && artists.length > 0 && !stacked && !unsureDuplicate.has(a.id) && [year, a.materials, dimensions, a.place].filter((v) => v != null && v !== "").length >= 2;
  works.push({
    legacy_id: a.id, merged_from: a.mergedFrom, title: blankTitle(a.title) ? null : a.title.trim(), title_kind: kind, title_display: displayTitle(a.title || "", kind, type),
    type, type_raw: a.type || null, year, materials: a.materials || null, dimensions,
    status: normStatus(a.status), status_raw: a.status || null, status_recorded: !!a.status,
    country_code: "NZ", region: p.region, district: p.district, locality: p.locality, suburb: p.suburb,
    place_name: p.place, place_slug: p.placeSlug, place_kind: p.locality ? p.localityKind : "district",
    lat: a.lat, lng: a.lng, location_approximate: approximate, wikidata: a.wikidata || null,
    is_indexable: indexable, is_published: !hide, hidden_reason: hide, artists,
    sources: a.sources.map((s) => ({ name: s.name, url: s.url || null, licence: OPEN.test(s.licence || "") ? s.licence : "Facts only", licence_url: s.licenceUrl || null, is_open: OPEN.test(s.licence || "") })),
  });
}

// ── Addresses, rebuilt on the cleaned titles ────────────────────────────────
const used = new Set();
for (const w of works) {
  const base = slug([w.title_kind === "given" ? w.title : w.title_display, w.artists[0] || (w.title_kind === "none" ? w.suburb : "")].filter(Boolean).join(" ")) || "artwork";
  let s = base;
  if (used.has(`${w.place_slug}/${s}`)) s = slug(`${base} ${w.year || w.suburb || ""}`) || base;
  for (let n = 2; used.has(`${w.place_slug}/${s}`); n++) s = `${base}-${n}`;
  used.add(`${w.place_slug}/${s}`);
  w.slug = s;
}

// ── Places ──────────────────────────────────────────────────────────────────
const places = new Map();
for (const w of works) {
  if (!places.has(w.place_slug)) places.set(w.place_slug, { slug: w.place_slug, name: w.place_name, kind: w.place_kind, region: w.region, district: w.district, works: 0, lat: 0, lng: 0 });
  const p = places.get(w.place_slug); p.works++; p.lat += w.lat; p.lng += w.lng;
}
for (const p of places.values()) { p.lat = +(p.lat / p.works).toFixed(5); p.lng = +(p.lng / p.works).toFixed(5); }

writeFileSync(join(OUT, "works.json"), JSON.stringify(works));
writeFileSync(join(OUT, "places.json"), JSON.stringify([...places.values()]));
writeFileSync(join(V, "review-duplicates.json"), JSON.stringify(review.map((d) => ({ ...d, a: find(d.a), b: find(d.b) })).filter((d) => d.a !== d.b), null, 1));
const summary = {
  before: RAW.length, after: works.length, mergedAway: RAW.length - works.length, sureMerges: sure.length, leftForReview: review.length,
  published: works.filter((w) => w.is_published).length, hidden: fixes.hidden, indexable: works.filter((w) => w.is_indexable).length,
  titleKinds: fixes.titleKinds, statusRecorded: works.filter((w) => w.status_recorded).length, approximate: fixes.approximate, yearsCleared: fixes.yearsCleared,
  types: Object.entries(works.reduce((c, w) => ((c[w.type] = (c[w.type] || 0) + 1), c), {})).sort((x, y) => y[1] - x[1]),
  places: places.size, openBacked: works.filter((w) => w.sources.some((s) => s.is_open)).length,
  examples: works.filter((w) => w.title_kind !== "given").slice(0, 8).map((w) => [w.title, w.title_display, `/public-art/new-zealand/${w.place_slug}/${w.slug}`]),
  mergedExamples: works.filter((w) => w.merged_from.length).slice(0, 5).map((w) => [w.title_display, w.sources.map((s) => s.name).join(" + ")]),
};
writeFileSync(join(V, "clean-summary.json"), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
