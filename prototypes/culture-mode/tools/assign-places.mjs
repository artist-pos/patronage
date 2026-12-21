// Places every work in the hierarchy country → region → district → locality → suburb, from its coordinates,
// using OpenStreetMap boundaries and place nodes (fetch-nz-places.mjs). Also normalises type and status,
// builds the permanent URL (/public-art/new-zealand/<place>/<work>) and checks it for collisions.
// Writes data/validation/placed.json and prints a summary.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const V = join(ROOT, "data/validation");
const { artworks: A } = JSON.parse(readFileSync(join(ROOT, "data/nz-public-art.json"), "utf8"));
const osm = (n) => JSON.parse(readFileSync(join(V, `osm-${n}.json`), "utf8")).elements;
const PATRONAGE = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : null; // optional regions/cities export

// ── Boundaries: even-odd ray casting over every member segment works without assembling rings.
function polys(elements) {
  return elements.filter((e) => e.type === "relation" && e.tags?.name).map((e) => {
    const segs = [];
    let minX = 999, maxX = -999, minY = 999, maxY = -999;
    for (const m of e.members || []) {
      if (m.type !== "way" || !m.geometry || (m.role && m.role !== "outer" && m.role !== "inner")) continue;
      for (let i = 1; i < m.geometry.length; i++) {
        const p = m.geometry[i - 1], q = m.geometry[i];
        segs.push([p.lon, p.lat, q.lon, q.lat]);
        minX = Math.min(minX, p.lon, q.lon); maxX = Math.max(maxX, p.lon, q.lon); minY = Math.min(minY, p.lat, q.lat); maxY = Math.max(maxY, p.lat, q.lat);
      }
    }
    return { name: e.tags.name, nameMi: e.tags["name:mi"] || null, segs, box: [minX, minY, maxX, maxY] };
  }).filter((p) => p.segs.length);
}
const inside = (p, x, y) => {
  if (x < p.box[0] || x > p.box[2] || y < p.box[1] || y > p.box[3]) return false;
  let c = false;
  for (const [x1, y1, x2, y2] of p.segs) if ((y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) c = !c;
  return c;
};
const regions = polys(osm("regions")), districts = polys(osm("districts"));
const places = osm("places").map((n) => ({ name: n.tags.name, nameMi: n.tags["name:mi"] || null, kind: n.tags.place, lat: n.lat, lng: n.lon }));
const metres = (p, q) => Math.hypot((p.lng - q.lng) * 111320 * Math.cos((p.lat * Math.PI) / 180), (p.lat - q.lat) * 110540);
const REACH = { city: 12000, town: 5000, village: 2500, hamlet: 1200 };
const LOCAL = places.filter((p) => REACH[p.kind]), SUB = places.filter((p) => /suburb|quarter|neighbourhood|locality/.test(p.kind));
const nearest = (a, list, reach) => { let best = null, bd = Infinity; for (const p of list) { if (Math.abs(p.lat - a.lat) > 0.15 || Math.abs(p.lng - a.lng) > 0.2) continue; const d = metres(a, p); const r = typeof reach === "number" ? reach : reach[p.kind]; if (d <= r && d < bd) { bd = d; best = p; } } return best; };
const shortDistrict = (n) => n.replace(/\s+(District|City)( Council)?$/i, "").replace(/^City of /i, "");

// ── Vocabularies.
const TYPE = [
  [/utility box|power box|cabinet|signal box/i, "painted-box"], [/pouwhenua|^pou\b|whakairo|carving|waharoa|tekoteko/i, "pou"],
  [/mural|graffiti|stencil|painting|street art|paste/i, "mural"], [/mosaic|tile/i, "mosaic"], [/window|stained/i, "window"],
  [/statue|bust/i, "statue"], [/memorial|monument|cenotaph/i, "memorial"], [/fountain/i, "fountain"], [/kinetic/i, "sculpture"],
  [/sculpt|installation|big thing|small stuff/i, "sculpture"],
];
const normType = (t) => { if (!t) return "other"; for (const [re, v] of TYPE) if (re.test(t)) return v; return "other"; };
const STATUS = [[/destroy/i, "destroyed"], [/removed|gone|decommission/i, "removed"], [/storage/i, "in-storage"], [/lost|unknown/i, "lost"], [/covered|painted over/i, "covered"], [/private/i, "private"], [/partly/i, "partly-visible"], [/progress/i, "in-progress"]];
const normStatus = (s) => { if (!s) return "standing"; for (const [re, v] of STATUS) if (re.test(s)) return v; return "standing"; };

// ── Slugs.
const slug = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "");

// Auckland the city is its urban area, Long Bay to Papakura and Swanson to Howick, not a 12 km circle round the
// CBD. Works inside it go on the Auckland page, unless they sit in a village that is itself inside. Hand-drawn.
const AUCKLAND_URBAN = (() => {
  const ring = [[174.745, -36.675], [174.7, -36.69], [174.665, -36.72], [174.64, -36.765], [174.6, -36.775], [174.575, -36.8], [174.555, -36.845], [174.565, -36.875], [174.59, -36.905], [174.62, -36.94], [174.68, -36.955], [174.74, -36.985], [174.78, -37.03], [174.86, -37.06], [174.89, -37.1], [174.95, -37.1], [174.985, -37.06], [174.99, -36.98], [174.965, -36.93], [174.94, -36.86], [174.9, -36.82], [174.84, -36.78], [174.8, -36.72], [174.775, -36.675]];
  const segs = ring.map((p, i) => [...p, ...ring[(i + 1) % ring.length]]);
  const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  return { segs, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
})();
const AUCKLAND = places.find((p) => p.kind === "city" && p.name === "Auckland");
const inAuckland = (p) => inside(AUCKLAND_URBAN, p.lng, p.lat);

const out = [];
let noRegion = 0, noDistrict = 0, viaLocality = 0, viaDistrict = 0;
for (const a of A) {
  const x = a.lng, y = a.lat;
  const region = regions.find((p) => inside(p, x, y)) || null;
  const district = districts.find((p) => inside(p, x, y)) || null;
  if (!region) noRegion++;
  if (!district) noDistrict++;
  let loc = nearest(a, LOCAL, REACH);
  if (inAuckland(a) && (!loc || !inAuckland(loc))) loc = AUCKLAND;
  const sub = loc && (loc.kind === "city" || loc.kind === "town") ? nearest(a, SUB, 2500) : null;
  const placeName = loc ? loc.name : district ? shortDistrict(district.name) : region ? region.name.replace(/ Region$/, "") : "New Zealand";
  loc ? viaLocality++ : viaDistrict++;
  out.push({
    id: a.id, title: a.title, artists: a.artists, type: normType(a.type), typeRaw: a.type, status: normStatus(a.status), statusRaw: a.status,
    region: region?.name || null, district: district?.name || null, locality: loc?.name || null, localityKind: loc?.kind || null, suburb: sub?.name || null,
    place: placeName, placeSlug: slug(placeName), lat: a.lat, lng: a.lng,
  });
}

// A district-level place must not share its slug with a town's page: "Auckland" (the district) would land its works on
// the Auckland city page. Use the district's full name ("Christchurch City", "Gisborne District"); when that is still
// the town's name, add "Region" ("Auckland Region"). Matches the district pages already published.
// Four district pages were published under the town's slug and hold the town's works too; their addresses stay.
const SHARED_DISTRICT_PAGES = new Set(["upper-hutt", "kaikoura", "taupo", "porirua"]);
const localitySlugs = new Set(out.filter((w) => w.locality).map((w) => w.placeSlug));
for (const w of out) {
  if (w.locality || !w.district || !localitySlugs.has(w.placeSlug) || SHARED_DISTRICT_PAGES.has(w.placeSlug)) continue;
  let name = w.district.replace(/\s+Council$/i, "");
  if (localitySlugs.has(slug(name))) name = `${name} Region`;
  w.place = name;
  w.placeSlug = slug(name);
}

// Work slugs: title + first artist; untitled works use the artist and suburb or place; collisions add the year, then a number.
const used = new Map();
let collisions = 0;
for (const w of out) {
  const a = A.find((x) => x.id === w.id);
  const titled = w.title && !/^untitled\b/i.test(w.title);
  const base = slug([titled ? w.title : "untitled", w.artists[0] || (titled ? "" : w.suburb || w.type)].filter(Boolean).join(" ")) || "work";
  let s = base;
  const key = (v) => `${w.placeSlug}/${v}`;
  if (used.has(key(s))) { collisions++; s = slug(`${base} ${a.year || w.suburb || ""}`) || base; }
  for (let n = 2; used.has(key(s)); n++) s = `${base}-${n}`;
  used.set(key(s), w.id);
  w.slug = s;
  w.url = `/public-art/new-zealand/${w.placeSlug}/${s}`;
}

const count = (f) => { const m = new Map(); for (const w of out) m.set(f(w), (m.get(f(w)) || 0) + 1); return [...m.entries()].sort((p, q) => q[1] - p[1]); };
const placesCount = count((w) => w.placeSlug);
let cityMatch = null;
if (PATRONAGE) { const cs = new Set(PATRONAGE.cities.map((c) => c.slug)); const ps = placesCount.map(([p]) => p); cityMatch = { patronageCities: cs.size, placesMatchingACity: ps.filter((p) => cs.has(p)).length, worksInMatchingPlaces: placesCount.filter(([p]) => cs.has(p)).reduce((s, [, n]) => s + n, 0), citiesWithNoWorks: [...cs].filter((c) => !ps.includes(c)).length }; }
const summary = {
  boundaries: { regions: regions.length, districts: districts.length, places: places.length },
  noRegion, noDistrict, placedByLocality: viaLocality, placedByDistrict: viaDistrict,
  distinctPlaces: placesCount.length, placesWithOneWork: placesCount.filter(([, n]) => n === 1).length, placesWith10Plus: placesCount.filter(([, n]) => n >= 10).length,
  topPlaces: placesCount.slice(0, 15), regions: count((w) => w.region), types: count((w) => w.type), statuses: count((w) => w.status),
  slugCollisionsResolved: collisions, longestUrl: Math.max(...out.map((w) => w.url.length)), cityMatch,
  sample: out.filter((_, i) => i % 1100 === 0).map((w) => [w.title, w.place, w.suburb, w.district, w.url]),
  unplaced: out.filter((w) => !w.region).slice(0, 8).map((w) => [w.id, w.title, w.lat, w.lng]),
};
writeFileSync(join(V, "placed.json"), JSON.stringify(out));
writeFileSync(join(V, "places-summary.json"), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary, null, 1));
