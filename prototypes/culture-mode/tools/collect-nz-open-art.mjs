// Collects public artworks in Aotearoa from openly licensed sources only, into one dataset:
//   data/nz-open-art.json   (then collect-nz-facts-art.mjs adds the rest for map.html)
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
import { getJson, clean, year, splitArtists, merge, inNZ } from "./art-merge.mjs";

const LIC = {
  osm: { name: "OpenStreetMap", licence: "ODbL 1.0", credit: "© OpenStreetMap contributors", licenceUrl: "https://www.openstreetmap.org/copyright" },
  wikidata: { name: "Wikidata", licence: "CC0 1.0", credit: "Wikidata", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/" },
  ccc: { name: "Christchurch City Council", licence: "CC BY 4.0", credit: "Christchurch City Council, Public Place Art", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" },
  uhcc: { name: "Upper Hutt City Council", licence: "CC BY 4.0", credit: "Upper Hutt City Council, Points of Interest", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" },
};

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

// ── Run ──────────────────────────────────────────────────────────────────────
const got = {};
for (const [k, fn] of Object.entries({ wikidata, ccc: christchurch, uhcc: upperHutt, osm })) {
  try { got[k] = await fn(); console.log(`${LIC[k].name}: ${got[k].length}`); }
  catch (e) { got[k] = []; console.log(`${LIC[k].name}: FAILED (${e.message})`); }
}
// Wikidata first (best titles and creators), then councils, then OSM fills the rest.
const artworks = merge([got.wikidata, got.ccc, got.uhcc, got.osm])
  // keep the islands of Aotearoa only (OSM's NZ area also covers the Realm)
  .filter(inNZ)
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
