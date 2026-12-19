// Collects public artworks in Aotearoa from openly licensed sources only, into one dataset:
//   data/nz-open-art.json   (read by map.html)
//
//   node prototypes/culture-mode/tools/collect-nz-open-art.mjs
//
// Sources and their licences (each record keeps the sources it came from):
//   OpenStreetMap (tourism=artwork)                  ODbL 1.0, © OpenStreetMap contributors
//   Wikidata (sculptures, murals, statues, public art) CC0
//   Christchurch City Council, Public Place Art       CC BY 4.0
//   Upper Hutt City Council, Points of Interest (art) CC BY 4.0
//
// Facts only: titles, artists, dates, materials, coordinates, status, and a link back.
// No photographs or written descriptions. Sources that need permission are listed in
// docs/nz-public-art-sources.md and are deliberately not collected here.
//
// Because OpenStreetMap data is included, the combined file is a derivative database
// under the ODbL: it must stay available under the ODbL, with attribution.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "nz-open-art.json");
const UA = { "User-Agent": "nz-public-art-map/0.1 (concept prototype)" };

const LIC = {
  osm: { name: "OpenStreetMap", licence: "ODbL 1.0", credit: "© OpenStreetMap contributors", licenceUrl: "https://www.openstreetmap.org/copyright" },
  wikidata: { name: "Wikidata", licence: "CC0 1.0", credit: "Wikidata", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/" },
  ccc: { name: "Christchurch City Council", licence: "CC BY 4.0", credit: "Christchurch City Council, Public Place Art", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" },
  uhcc: { name: "Upper Hutt City Council", licence: "CC BY 4.0", credit: "Upper Hutt City Council, Points of Interest", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" },
};

async function getJson(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url.slice(0, 80)}`);
      return await r.json();
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((res) => setTimeout(res, 5000 * attempt));
    }
  }
}

const clean = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : s) || null;
const year = (v) => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v > 3000 ? new Date(v).getUTCFullYear() : v;
  const m = String(v).match(/\b(1[6-9]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : null;
};
const splitArtists = (s) => (s ? String(s).split(/\s*(?:;|\s&\s|\band\b|,\s(?=[A-Z]))\s*/).map(clean).filter((a) => a && !/^(unknown|anonymous|n\/?a|\?)$/i.test(a)) : []);

// ── OpenStreetMap ────────────────────────────────────────────────────────────
async function osm() {
  const q = '[out:json][timeout:180];area["ISO3166-1"="NZ"][admin_level=2]->.nz;nwr["tourism"="artwork"](area.nz);out center tags;';
  const j = await getJson("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: "data=" + encodeURIComponent(q) });
  return j.elements
    .map((e) => {
      const t = e.tags || {};
      const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
      return {
        title: clean(t.name || t["name:en"] || t["name:mi"]),
        artists: splitArtists(t.artist_name || t.artist),
        type: clean(t.artwork_type),
        year: year(t.start_date),
        materials: clean(t.material),
        lat, lng,
        place: clean([t["addr:street"], t["addr:suburb"] || t["addr:city"]].filter(Boolean).join(", ")),
        status: null,
        wikidata: t.wikidata || null,
        sources: [{ ...LIC.osm, url: `https://www.openstreetmap.org/${e.type}/${e.id}` }],
      };
    })
    .filter((r) => r.lat != null);
}

// ── Wikidata ─────────────────────────────────────────────────────────────────
async function wikidata() {
  const sparql = `
SELECT ?w ?wLabel ?coord ?inception (GROUP_CONCAT(DISTINCT ?creatorLabel; separator="|") AS ?creators)
       (GROUP_CONCAT(DISTINCT ?matLabel; separator=", ") AS ?mats) (SAMPLE(?typeLabel) AS ?typeL) (SAMPLE(?placeLabel) AS ?placeL)
WHERE {
  ?w wdt:P17 wd:Q664; wdt:P625 ?coord; wdt:P31 ?t.
  ?t wdt:P279* ?root. VALUES ?root { wd:Q860861 wd:Q219423 wd:Q557141 wd:Q179700 wd:Q20437094 }
  OPTIONAL { ?w wdt:P571 ?inception. }
  OPTIONAL { ?w wdt:P170 ?creator. ?creator rdfs:label ?creatorLabel. FILTER(LANG(?creatorLabel) = "en") }
  OPTIONAL { ?w wdt:P186 ?mat. ?mat rdfs:label ?matLabel. FILTER(LANG(?matLabel) = "en") }
  OPTIONAL { ?t rdfs:label ?typeLabel. FILTER(LANG(?typeLabel) = "en") }
  OPTIONAL { ?w wdt:P131 ?place. ?place rdfs:label ?placeLabel. FILTER(LANG(?placeLabel) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mi". }
} GROUP BY ?w ?wLabel ?coord ?inception`;
  const j = await getJson("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(sparql), { headers: { Accept: "application/sparql-results+json" } });
  const byId = new Map();
  for (const b of j.results.bindings) {
    const qid = b.w.value.split("/").pop();
    const m = b.coord.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    if (!m || byId.has(qid)) continue;
    const label = b.wLabel?.value;
    byId.set(qid, {
      title: label && label !== qid ? clean(label) : null,
      artists: b.creators?.value ? b.creators.value.split("|").map(clean).filter(Boolean) : [],
      type: clean(b.typeL?.value),
      year: year(b.inception?.value),
      materials: clean(b.mats?.value),
      lat: Number(m[2]), lng: Number(m[1]),
      place: clean(b.placeL?.value),
      status: null,
      wikidata: qid,
      sources: [{ ...LIC.wikidata, url: `https://www.wikidata.org/wiki/${qid}` }],
    });
  }
  return [...byId.values()];
}

// ── ArcGIS feature layers (councils) ─────────────────────────────────────────
async function arcgis(layerUrl, where = "1=1") {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const j = await getJson(`${layerUrl}/query?where=${encodeURIComponent(where)}&outFields=*&outSR=4326&returnGeometry=true&resultOffset=${offset}&resultRecordCount=1000&f=json`);
    out.push(...(j.features || []));
    if (!j.exceededTransferLimit || !(j.features || []).length) break;
  }
  return out;
}

async function christchurch() {
  const base = "https://gis.ccc.govt.nz/server/rest/services/OpenData/Furniture/FeatureServer";
  const [art, sites] = await Promise.all([arcgis(`${base}/0`), arcgis(`${base}/1`)]);
  const siteName = new Map(sites.map((s) => [s.attributes.PublicPlaceArtSiteID, clean(s.attributes.PublicPlaceArtSiteName)]));
  // Asset names are often internal codes ("L1DUSSELDORFLIGHTPOLEARTWORK"): use the
  // site's name instead, and turn readable ALL-CAPS names into title case.
  const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
  const readable = (s) => s && /\s/.test(s) && !/\d|[A-Z]{14,}/.test(s);
  const skipTypes = new Set(["Try Pot", "Lamp Stand", "Not In List"]);
  // Works made of several assets (14 poles of one work) become one record per site and name.
  const groups = new Map();
  for (const f of art) {
    const a = f.attributes;
    if (!f.geometry || a.Type === "Monument" || skipTypes.has(a.SubType)) continue;
    const site = siteName.get(a.PublicPlaceArtSiteID) || null;
    const name = clean(a.AssetName);
    const title = readable(name) ? (name === name.toUpperCase() ? titleCase(name) : name) : site;
    const key = `${a.PublicPlaceArtSiteID}|${(title || "").toLowerCase()}`;
    if (groups.has(key)) { groups.get(key).parts++; continue; }
    groups.set(key, {
      parts: 1,
      rec: {
        title,
        artists: splitArtists(a.Artist),
        type: clean(a.SubType && a.SubType !== "Unknown" ? a.SubType.replace(/([a-z])([A-Z])/g, "$1 $2") : a.Type),
        year: year(a.InstalledDate || a.CommissionDate),
        materials: clean(a.Construction && !/unknown|none/i.test(a.Construction) ? a.Construction : null),
        lat: f.geometry.y, lng: f.geometry.x,
        place: site && site !== title ? site : null,
        status: clean(a.ServiceStatus),
        wikidata: null,
        sources: [{ ...LIC.ccc, url: "https://opendata-christchurchcity.hub.arcgis.com/search?q=Public%20Place%20Art", ref: `PublicPlaceArtID ${a.PublicPlaceArtID}` }],
      },
    });
  }
  return [...groups.values()].map((g) => g.rec);
}

async function upperHutt() {
  const layer = "https://maps.upperhutt.govt.nz/arcgis/rest/services/Community_Information/FeatureServer/7";
  const feats = await arcgis(layer);
  return feats
    .filter((f) => f.geometry && (/sculpt|mural|carving|pou|artwork/i.test(f.attributes.Type || "") || f.attributes.Artist))
    .map((f) => {
      const a = f.attributes;
      return {
        title: clean(a.Name),
        artists: splitArtists(a.Artist),
        type: clean(a.Type),
        year: year(a.Installation_Date),
        materials: null,
        lat: f.geometry.y, lng: f.geometry.x,
        place: clean([a.Location, a.Suburb].filter(Boolean).join(", ")),
        status: null,
        wikidata: null,
        sources: [{ ...LIC.uhcc, url: "https://maps.upperhutt.govt.nz/arcgis/rest/services/Community_Information/FeatureServer/7", ref: `OBJECTID ${a.OBJECTID}` }],
      };
    });
}

// ── Merge duplicates across sources ──────────────────────────────────────────
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\b(the|a|of|and)\b/g, " ").replace(/\s+/g, " ").trim();
const tokens = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 2));
function similar(a, b) {
  if (!a || !b) return false;
  if (norm(a) === norm(b)) return true;
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return false;
  let n = 0; for (const t of A) if (B.has(t)) n++;
  return n / Math.min(A.size, B.size) >= 0.6;
}
function metres(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function absorb(into, r) {
  for (const k of ["title", "type", "year", "materials", "place", "status", "wikidata"]) if (into[k] == null && r[k] != null) into[k] = r[k];
  for (const a of r.artists) if (!into.artists.some((x) => norm(x) === norm(a))) into.artists.push(a);
  into.sources.push(...r.sources);
}

function merge(lists) {
  const out = [];
  const byQid = new Map();
  // grid for proximity lookups (~0.002° cells)
  const grid = new Map();
  const cell = (r) => `${Math.floor(r.lat / 0.002)}:${Math.floor(r.lng / 0.002)}`;
  for (const list of lists) for (const r of list) {
    let hit = r.wikidata ? byQid.get(r.wikidata) : null;
    if (!hit) {
      const [cy, cx] = cell(r).split(":").map(Number);
      for (let dy = -1; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1 && !hit; dx++)
        for (const o of grid.get(`${cy + dy}:${cx + dx}`) || [])
          if (o.sources[0].name !== r.sources[0].name && metres(o, r) < 40 && similar(o.title, r.title)) { hit = o; break; }
    }
    if (hit) { absorb(hit, r); if (r.wikidata) byQid.set(r.wikidata, hit); continue; }
    const rec = { ...r, artists: [...r.artists], sources: [...r.sources] };
    out.push(rec);
    if (rec.wikidata) byQid.set(rec.wikidata, rec);
    const k = cell(rec); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(rec);
  }
  return out;
}

// ── Run ──────────────────────────────────────────────────────────────────────
const got = {};
for (const [k, fn] of Object.entries({ wikidata, ccc: christchurch, uhcc: upperHutt, osm })) {
  try { got[k] = await fn(); console.log(`${LIC[k].name}: ${got[k].length}`); }
  catch (e) { got[k] = []; console.log(`${LIC[k].name}: FAILED (${e.message})`); }
}
// Wikidata first (best titles and creators), then councils, then OSM fills the rest.
const artworks = merge([got.wikidata, got.ccc, got.uhcc, got.osm])
  // keep the islands of Aotearoa only (OSM's NZ area also covers the Realm)
  .filter((r) => r.lat < -33 && r.lat > -48 && r.lng > 165 && r.lng < 179.9)
  .map((r, i) => ({ id: `nz-${i + 1}`, ...r }));

const counts = Object.fromEntries(Object.keys(LIC).map((k) => [LIC[k].name, artworks.filter((r) => r.sources.some((s) => s.name === LIC[k].name)).length]));
writeFileSync(OUT, JSON.stringify({
  generated: new Date().toISOString(),
  licence: "Open Database License (ODbL) 1.0, because it includes OpenStreetMap data. Other sources: Wikidata (CC0), Christchurch City Council and Upper Hutt City Council (CC BY 4.0).",
  attribution: Object.values(LIC).map((l) => `${l.credit} (${l.licence})`),
  counts,
  artworks,
}));
console.log(`\n${artworks.length} artworks after merging duplicates →`, OUT);
console.log(counts);
console.log("with artist:", artworks.filter((r) => r.artists.length).length, "| with title:", artworks.filter((r) => r.title).length);
