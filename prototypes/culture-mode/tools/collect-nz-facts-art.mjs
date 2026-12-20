// Adds public artworks from sources that state no licence, taking facts only, then
// combines them with the open dataset for the map:
//   data/nz-facts-art.json    facts from unlicensed sources
//   data/nz-public-art.json   open + facts, merged (read by map.html)
//
//   node prototypes/culture-mode/tools/collect-nz-open-art.mjs    (first)
//   node prototypes/culture-mode/tools/collect-nz-facts-art.mjs
//
// Facts only: title, artists, type, year, materials, dimensions, place, status,
// coordinates, and a link back to the source. Never photographs or written descriptions.
// Left out on purpose: Marlborough District Council (its licence forbids outside use) and
// Street Art Cities (its terms forbid copying). Watch This Space's /api is disallowed by
// its robots.txt, so its public mural pages are read instead, slowly.
// See docs/nz-public-art-sources.md.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getJson, getText, clean, year, splitArtists, decode, merge, inNZ } from "./art-merge.mjs";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const FACTS = "No licence stated · facts only";
const src = (name, url, ref) => ({ name, licence: FACTS, url, ...(ref ? { ref } : {}) });

// ── publicart.nz (Public Art Heritage Aotearoa New Zealand) ──────────────────
const CONDITION = {
  foundPubliclyVisible: "Publicly visible", hiddenInStorage: "In storage", destroyed: "Destroyed",
  lostWhereaboutsUnknown: "Lost, whereabouts unknown", decommissioned: "Decommissioned",
  hiddenPrivateLocation: "In a private location", hiddenBehindWallPaintedOver: "Covered or painted over",
};
async function publicArtNz() {
  const html = await getText("https://publicart.nz/map");
  const data = JSON.parse(html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]);
  const text = (arr) => clean((arr || []).find((t) => t.languageCode === "en-NZ")?.content || arr?.[0]?.content);
  const out = [];
  for (const a of data.props.pageProps.artworks) {
    const loc = (a.locations || []).find((l) => !l.endAt && l.latLng) || (a.locations || []).find((l) => l.latLng);
    if (!loc) continue;
    const artists = (a.artists || [])
      .filter((p) => !p.roles || p.roles.some((r) => /artist|designer|sculptor|carver/i.test(r.content)))
      .map((p) => clean(p.preferredName?.content)).filter(Boolean);
    out.push({
      title: text(a.title),
      artists,
      type: clean((a.objectTypes || []).join(", ")),
      year: year(a.startDate),
      materials: clean((a.mediumTypes || []).join(", ")),
      dimensions: clean(a.dimensions),
      lat: loc.latLng.lat, lng: loc.latLng.lng,
      place: text(loc.title),
      status: CONDITION[a.condition] || clean(a.condition),
      wikidata: null,
      sources: [src("publicart.nz", `https://publicart.nz/${a.slug}`)],
    });
  }
  return out;
}

// ── Auckland Council Art Collection (already collected for the Culture Mode demo) ──
function auckland() {
  const d = JSON.parse(readFileSync(join(DATA, "auckland-public-art.json"), "utf8"));
  return d.artworks.filter((a) => a.lat && a.lon).map((a) => ({
    title: clean(a.title),
    artists: (a.artists || []).map(clean).filter(Boolean),
    type: null,
    year: year(a.date),
    materials: clean(a.medium),
    dimensions: clean(a.dimensions),
    lat: a.lat, lng: a.lon,
    place: clean(a.address),
    status: null,
    wikidata: null,
    sources: [src("Auckland Council Art Collection", a.source_url)],
  }));
}

// ── Watch This Space (Ōtautahi Christchurch murals) ──────────────────────────
// One public page per mural, from the sitemap; cached so reruns only fetch new pages.
async function watchThisSpace() {
  const CACHE = join(tmpdir(), "wts-mural-pages.json");
  const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
  const sitemap = await getText("https://watchthisspace.org.nz/sitemap.xml");
  const urls = [...sitemap.matchAll(/<loc>([^<]+\/murals\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  const out = [];
  let fetched = 0;
  for (const url of urls) {
    if (!cache[url]) {
      try {
        const html = await getText(url, { headers: { "User-Agent": "Mozilla/5.0 (nz-public-art-map research)" } });
        cache[url] = parseWts(html);
      } catch (e) { console.log("  skipped", url, e.message); continue; }
      if (++fetched % 50 === 0) { writeFileSync(CACHE, JSON.stringify(cache)); console.log(`  Watch This Space: ${fetched} pages`); }
      await new Promise((r) => setTimeout(r, 700));
    }
    const m = cache[url];
    if (!m || m.lat == null) continue;
    out.push({ ...m, wikidata: null, sources: [src("Watch This Space", url)] });
  }
  writeFileSync(CACHE, JSON.stringify(cache));
  return out;
}
function parseWts(html) {
  const strip = (s) => clean(decode(s.replace(/<[^>]+>/g, " ")));
  const title = strip((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "");
  const intro = (html.match(/<\/h1><div[^>]*type-intro[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
  const artists = [...intro.matchAll(/<a[^>]*href="\/artists\/[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => strip(m[1])).filter(Boolean);
  const facts = {};
  for (const m of html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)) facts[strip(m[1]).toLowerCase()] = strip(m[2]);
  const ll = html.match(/destination=(-?\d+\.\d+),(-?\d+\.\d+)/);
  return {
    title: title && !/^untitled$/i.test(title) ? title : null,
    artists,
    type: facts.medium || "Mural",
    year: year(facts.year || facts.painted || facts.date),
    materials: null,
    dimensions: null,
    lat: ll ? Number(ll[1]) : null, lng: ll ? Number(ll[2]) : null,
    place: facts.suburb || null,
    status: facts.status || null,
  };
}

// ── Graffiato (Taupō street art festival) ───────────────────────────────────
async function graffiato() {
  const html = await getText("https://taupostreetart.com/map/");
  const list = JSON.parse(html.match(/window\.artworks = (\[[\s\S]*?\]);/)[1]);
  return list.filter((a) => a.latitude && a.longitude).map((a) => {
    // titles are "Artist X Artist - 2026"
    const name = decode(a.title || "");
    const m = name.match(/^(.*?)\s*[-–]\s*((?:19|20)\d\d)\s*$/);
    const who = m ? m[1] : name;
    return {
      title: null,
      artists: (a.artist ? splitArtists(a.artist) : who.split(/\s+x\s+|\s*&\s*|\s+and\s+/i)).map(clean).filter(Boolean),
      type: "Mural",
      year: m ? Number(m[2]) : null,
      materials: null, dimensions: null,
      lat: Number(a.latitude), lng: Number(a.longitude),
      place: "Taupō",
      status: a.status === "Gone, But Not Forgotten" ? "Gone" : clean(a.status),
      wikidata: null,
      sources: [src("Graffiato", a.url)],
    };
  });
}

// ── Boon (Kirikiriroa Hamilton street art festival, sculpture trail, light works) ──
// Its murals-and-map page carries a JSON list of markers.
const BOON_TYPES = { SAF: "Mural", BOC: "Mural", BST: "Sculpture (temporary trail)", BAD: "Light installation (temporary)" };
async function boon() {
  const page = "https://www.boonarts.co.nz/murals-and-map";
  const html = await getText(page);
  const at = html.indexOf('"artworkMapUrl"');
  if (at < 0) throw new Error("marker list not found");
  // walk back to the array's opening bracket, then match brackets to its end
  let start = html.lastIndexOf('[{"id":', at);
  let depth = 0, end = -1, inStr = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inStr) { if (ch === "\\") i++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "[" || ch === "{") depth++;
    else if ((ch === "]" || ch === "}") && --depth === 0) { end = i + 1; break; }
  }
  const markers = JSON.parse(html.slice(start, end));
  return markers.filter((m) => m.position?.lat).map((m) => {
    const artists = [];
    (function walk(o) {
      if (!o || typeof o !== "object") return;
      if (o.taxonomy === "boon_artist" && o.name) artists.push(decode(o.name));
      for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
    })(m);
    const festival = (m.festivals || [])[0]?.name || "";
    const code = festival.split(" ")[0];
    const t = clean(decode(m.title || ""));
    const gone = /removed|no longer/i.test(`${m.title} ${m.location} ${m.note}`);
    return {
      title: t && !/^(19|20)\d\d\b/.test(t) ? t : null,
      artists: [...new Set(artists)].map(clean).filter(Boolean),
      type: BOON_TYPES[code] || "Mural",
      year: year(festival) ?? year(m.title),
      materials: null, dimensions: null,
      lat: m.position.lat, lng: m.position.lng,
      place: gone ? "Kirikiriroa Hamilton" : clean(decode(m.location || "")) || "Kirikiriroa Hamilton",
      status: gone ? "Removed" : null,
      wikidata: null,
      sources: [src("Boon", m.artistUrl || page, festival || null)],
    };
  });
}

// ── Council Google My Maps (Chorus cabinets) ─────────────────────────────────
const MY_MAPS = [
  { mid: "16-cE7Bi6V8sw-nKf-GF6SgjvxzbZGys", name: "Horowhenua District Council", type: "Chorus cabinet", place: "Horowhenua" },
];
async function myMaps() {
  const out = [];
  for (const m of MY_MAPS) {
    const kml = await getText(`https://www.google.com/maps/d/kml?mid=${m.mid}&forcekml=1`);
    for (const pm of kml.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
      const name = clean(decode((pm[1].match(/<name>([\s\S]*?)<\/name>/) || [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "") || ""));
      const c = (pm[1].match(/<coordinates>\s*(-?[\d.]+),(-?[\d.]+)/) || []);
      if (!c[1]) continue;
      out.push({
        title: name, artists: [], type: m.type, year: null, materials: null, dimensions: null,
        lat: Number(c[2]), lng: Number(c[1]), place: m.place, status: null, wikidata: null,
        sources: [src(m.name, `https://www.google.com/maps/d/viewer?mid=${m.mid}`)],
      });
    }
  }
  return out;
}

// ── NZ Outdoor Art (outdoorart.nz, now offline): its Google My Map is still live ──
// Facts only: the photos and descriptions stay out. Folders: Pou, Sculptures, Boxes, Murals.
const OUTDOOR_ART_MID = "151aWXlgdp1luHma-CMpZBaK88Vc";
const OUTDOOR_ART_TYPES = { Pou: "Pou", Sculptures: "Sculpture", Boxes: "Painted utility box", Murals: "Mural" };
async function outdoorArt() {
  const kml = await getText(`https://www.google.com/maps/d/kml?mid=${OUTDOOR_ART_MID}&forcekml=1`);
  const out = [];
  for (const f of kml.matchAll(/<Folder>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/Folder>/g)) {
    const type = OUTDOOR_ART_TYPES[f[1].trim()] || null;
    for (const pm of f[2].matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
      const p = pm[1];
      const data = (k) => { const m = p.match(new RegExp(`<Data name="${k}">\\s*<value>([\\s\\S]*?)</value>`)); return m ? clean(decode(m[1].replace(/<!\[CDATA\[|\]\]>/g, ""))) : null; };
      const c = p.match(/<coordinates>\s*(-?[\d.]+),(-?[\d.]+)/);
      if (!c) continue;
      const name = clean(decode((p.match(/<name>([\s\S]*?)<\/name>/) || [])[1]?.replace(/<!\[CDATA\[|\]\]>/g, "") || ""));
      out.push({
        title: name ? name.replace(/^["“”]+|["“”]+$/g, "").trim() || null : null,
        artists: splitArtists(data("artist")), type, year: year(Number(data("year")) || null),
        materials: null, dimensions: null, lat: Number(c[2]), lng: Number(c[1]),
        place: data("address"), status: null, wikidata: null,
        sources: [src("NZ Outdoor Art", `https://www.google.com/maps/d/viewer?mid=${OUTDOOR_ART_MID}`)],
      });
    }
  }
  return out;
}

// ── Council and agency map layers with no stated licence ─────────────────────
async function arcgis(layerUrl) {
  const j = await getJson(`${layerUrl}/query?where=1%3D1&outFields=*&outSR=4326&returnGeometry=true&f=json`);
  return (j.features || []).filter((f) => f.geometry && f.geometry.y != null);
}
async function newPlymouth() {
  const layer = "https://services2.arcgis.com/JthOmqz8HxPqljUO/arcgis/rest/services/PublicArt_view/FeatureServer/0";
  return (await arcgis(layer)).map(({ attributes: a, geometry: g }) => ({
    title: clean(a.Art_title), artists: splitArtists(a.Artist), type: clean(a.Art_type), year: year(a.Year_created),
    materials: null, dimensions: null, lat: g.y, lng: g.x, place: clean(a.Location_description), status: clean(a.Status), wikidata: null,
    sources: [src("New Plymouth District Council", layer, `Art_ID ${a.Art_ID ?? a.OBJECTID}`)],
  }));
}
async function nzta() {
  const layer = "https://services.arcgis.com/CXBb7LAjgIIdcsPt/arcgis/rest/services/Tekoteko_Pouwhenua_and_Murals/FeatureServer/0";
  return (await arcgis(layer)).map(({ attributes: a, geometry: g }) => ({
    title: null, artists: [], type: clean(a.artworkType || a.Type), year: null,
    materials: null, dimensions: null, lat: g.y, lng: g.x, place: clean(a.locationName), status: null, wikidata: null,
    sources: [src("Waka Kotahi NZ Transport Agency", layer, `OBJECTID ${a.OBJECTID}`)],
  }));
}

// ── More council and community map layers (found on ArcGIS Online) ───────────
async function wellingtonMurals() {
  const layer = "https://gis.wcc.govt.nz/arcgis/rest/services/Community/WCCMurals/MapServer/0";
  return (await arcgis(layer)).map(({ attributes: a, geometry: g }) => ({
    title: clean(a.Title), artists: splitArtists(a.Artist), type: "Mural", year: year(a.Year),
    materials: null, dimensions: null, lat: g.y, lng: g.x, place: clean(a.Address || a.Location), status: clean(a.Status), wikidata: null,
    sources: [src("Wellington City Council", "https://www.arcgis.com/home/item.html?id=00b9cd0ead4b4c48974eda125aada3ab", `pakiTara-toi OBJECTID ${a.OBJECTID}`)],
  }));
}
async function rotorua() {
  const app = "https://services6.arcgis.com/NIWVPpy3nWPIOE2J/arcgis/rest/services/Art_Sculpture_Data_For_app/FeatureServer/0";
  const trail = "https://services6.arcgis.com/NIWVPpy3nWPIOE2J/arcgis/rest/services/Art_Trail_WFL1/FeatureServer/0";
  const a1 = (await arcgis(app)).map(({ attributes: a, geometry: g }) => ({
    // Creator often carries iwi affiliations after a dash: keep the name
    title: clean(a.Description), artists: a.Creator ? [clean(a.Creator.split(/\s[-–]\s/)[0])] : [], type: clean(a.Art_Type), year: null,
    materials: clean(a.Material), dimensions: null, lat: g.y, lng: g.x, place: "Rotorua", status: null, wikidata: null,
    sources: [src("Rotorua Lakes Council", app, `OBJECTID ${a.OBJECTID}`)],
  }));
  const a2 = (await arcgis(trail)).filter(({ attributes: a }) => a.Type !== "Architecture").map(({ attributes: a, geometry: g }) => ({
    title: clean(a.Name), artists: splitArtists(a.Artist), type: clean(a.Type), year: year(a.Year),
    materials: clean(a.Media), dimensions: null, lat: g.y, lng: g.x, place: "Rotorua", status: null, wikidata: null,
    sources: [src("Rotorua Lakes Council", trail, `Art trail ${a.Field ?? a.OBJECTID}`)],
  }));
  return merge([a1, a2.map((r) => ({ ...r, sources: [{ ...r.sources[0], name: "Rotorua Lakes Council (trail)" }] }))])
    .map((r) => ({ ...r, sources: r.sources.map((s) => ({ ...s, name: "Rotorua Lakes Council" })) }));
}
async function newPlymouthStreetArt() {
  const layer = "https://services2.arcgis.com/JthOmqz8HxPqljUO/arcgis/rest/services/NP_Street_Art_Locations___Photos___Sheet1/FeatureServer/0";
  return (await arcgis(layer)).map(({ attributes: a, geometry: g }) => ({
    title: clean(a.title), artists: splitArtists(a.artist), type: "Mural", year: null,
    materials: null, dimensions: null, lat: g.y ?? a.y, lng: g.x ?? a.x, place: "Ngāmotu New Plymouth", status: null, wikidata: null,
    sources: [src("New Plymouth District Council", "https://www.arcgis.com/home/item.html?id=553bca64cd844f9fad2897a9c35acda7", `Street art ${a.location_artwork ?? a.ObjectId}`)],
  }));
}
async function gore() {
  const layer = "https://services7.arcgis.com/308bMeGCJ1H5zqO0/arcgis/rest/services/Street_Art_Locations/FeatureServer/0";
  return (await arcgis(layer)).map(({ attributes: a, geometry: g }) => ({
    title: null, artists: [], type: "Street art", year: null, materials: null, dimensions: null,
    lat: g.y, lng: g.x, place: clean(String(a.Name || "").replace(/^\d+\.\s*/, "")) + ", Gore", status: null, wikidata: null,
    sources: [src("Gore District Council", "https://www.arcgis.com/home/item.html?id=9a724eab95fd4e05aadbfad0cd8faee6", `Street art walk ${a.Label ?? a.OBJECTID}`)],
  }));
}
async function southWairarapa() {
  const layer = "https://services3.arcgis.com/iGy0dsmlSzs6SHAh/arcgis/rest/services/Artwork/FeatureServer/0";
  return (await arcgis(layer)).map(({ attributes: a, geometry: g }) => ({
    title: clean(a.artwork_na), artists: [], type: clean(a.specific_t), year: year(a.date_creat),
    materials: clean(a.constructi), dimensions: null, lat: g.y, lng: g.x, place: clean(a.park_name), status: null, wikidata: null,
    sources: [src("South Wairarapa District Council", layer, a.gis_id)],
  }));
}
// NZTM2000 (EPSG:2193) to longitude/latitude: inverse transverse Mercator on GRS80
function nztmToLL(E, N) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, lon0 = 173 * Math.PI / 180, FE = 1600000, FN = 10000000;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2), n = f / (2 - f);
  const A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const mu = (N - FN) / (k0 * A);
  const b1 = 3 * n / 2 - 27 * n ** 3 / 32, b2 = 21 * n * n / 16 - 55 * n ** 4 / 32, b3 = 151 * n ** 3 / 96, b4 = 1097 * n ** 4 / 512;
  const phi1 = mu + b1 * Math.sin(2 * mu) + b2 * Math.sin(4 * mu) + b3 * Math.sin(6 * mu) + b4 * Math.sin(8 * mu);
  const s = Math.sin(phi1), c = Math.cos(phi1), t = Math.tan(phi1);
  const N1 = a / Math.sqrt(1 - e2 * s * s), R1 = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, C1 = ep2 * c * c, T1 = t * t;
  const D = (E - FE) / (N1 * k0);
  const lat = phi1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
  return [lon * 180 / Math.PI, lat * 180 / Math.PI];
}
// Web maps that carry their points inside the map itself (Web Mercator or NZTM)
async function embeddedWebMap(id, layerTitle) {
  const d = await getJson(`https://www.arcgis.com/sharing/rest/content/items/${id}/data?f=json`);
  const toLL = (x, y) => [(x / 6378137) * (180 / Math.PI), (Math.atan(Math.exp(y / 6378137)) * 2 - Math.PI / 2) * (180 / Math.PI)];
  const out = [];
  for (const ol of d.operationalLayers || []) {
    if (layerTitle && ol.title !== layerTitle) continue;
    for (const l of ol.featureCollection?.layers || []) for (const f of l.featureSet?.features || []) {
      if (!f.geometry || f.geometry.x == null) continue;
      const wkid = f.geometry.spatialReference?.wkid || l.featureSet.spatialReference?.wkid || l.layerDefinition?.spatialReference?.wkid || 102100;
      const [lng, lat] = wkid === 4326 ? [f.geometry.x, f.geometry.y] : wkid === 2193 ? nztmToLL(f.geometry.x, f.geometry.y) : toLL(f.geometry.x, f.geometry.y);
      out.push({ a: f.attributes, lat, lng });
    }
  }
  return out;
}
const html2text = (s) => clean(decode(String(s || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")));
async function whanganui() {
  const id = "eb1ac6ce314a498cb0aee4829b9b1c0a";
  return (await embeddedWebMap(id)).map(({ a, lat, lng }) => {
    const name = html2text(a.name);
    const by = name.match(/\bby\s+(.+?)(?:\s+aka\s+(.+))?$/i);
    return {
      title: by ? null : name, artists: by ? [clean(by[1])] : [], type: "Mural", year: year(html2text(a.description)),
      materials: null, dimensions: null, lat, lng, place: "Whanganui", status: null, wikidata: null,
      sources: [src("Whanganui street art map", `https://www.arcgis.com/home/item.html?id=${id}`)],
    };
  });
}
async function kaikoura() {
  const id = "8f11507cdcdb41e1a050c8a673a156d9";
  return (await embeddedWebMap(id, "Kaikōura Street Art")).map(({ a, lat, lng }) => {
    const text = html2text(a.DESCRIPTION);
    const by = text && text.match(/\bby\s+((?:[A-Z][\w'’.-]+)(?:\s+(?:[A-Z][\w'’.-]+|&|and)){0,4})/);
    return {
      title: null, artists: by ? splitArtists(by[1]) : [], type: "Mural", year: year(text),
      materials: null, dimensions: null, lat, lng, place: "Kaikōura", status: null, wikidata: null,
      sources: [src("Kaikōura street art map", `https://www.arcgis.com/home/item.html?id=${id}`, clean(a.TITLE))],
    };
  });
}

async function palmerstonNorth() {
  const id = "604e6bfad5954dafab62a12c1d8f45ad";
  return (await embeddedWebMap(id)).map(({ a, lat, lng }) => {
    const text = html2text(a.description);
    const by = text && text.match(/\b(?:by|artist)\s+((?:[A-Z][\w'’.-]+)(?:\s+(?:[A-Z][\w'’.-]+|&|and)){0,4})/);
    return {
      // no year: the notes mention other dates (a chief's death, a building's opening)
      title: html2text(a.name), artists: by ? splitArtists(by[1].replace(/^artist\s+/i, "")) : [], type: null, year: null,
      materials: null, dimensions: null, lat, lng, place: "Te Papaioea Palmerston North", status: null, wikidata: null,
      sources: [src("Palmerston North City Council", `https://www.arcgis.com/home/item.html?id=${id}`)],
    };
  });
}

// ── Wellington Sculpture Trust (CSV from the trust's interactive map project) ──
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim()));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
}
async function wellingtonSculptureTrust() {
  const csv = await getText("https://raw.githubusercontent.com/cpbarrett9/WGTN-Sculptures/main/data/sculpture_database.csv");
  return parseCsv(csv).filter((r) => Number(r.y) && Number(r.x)).map((r) => {
    const [materials, dimensions] = String(r.attributes || "").split(/\s*\/\s*/);
    return {
      title: clean(r.title), artists: splitArtists(r.artist), type: "Sculpture", year: year(r.year),
      materials: clean(materials), dimensions: clean(dimensions), lat: Number(r.y), lng: Number(r.x),
      place: clean(r.site), status: /temporary/i.test(r.status || "") ? "Temporary" : null, wikidata: null,
      sources: [src("Wellington Sculpture Trust", clean(r.web_link) || "https://www.sculpture.org.nz/the-sculptures")],
    };
  });
}

// ── Coastal Arts Trail (Manawatū–Whanganui coast): public art markers only ──
async function coastalArtsTrail() {
  const page = "https://coastalartstrail.nz/map/";
  const html = await getText(page);
  const out = [];
  for (const m of html.matchAll(/<div class="single-gallery single-gallery-marker"([\s\S]*?)>([\s\S]*?)<\/div>\s*<\/div>/g)) {
    const attr = (k) => (m[1].match(new RegExp(`data-${k}="([^"]*)"`)) || [])[1];
    if (attr("marker-type") !== "2") continue; // 2 = Public Art in the map's legend
    const name = clean(decode(attr("gallery-name") || ""));
    // "Title by Artist, 1972" (sometimes "…, 1972, 2003" for a work remade or moved)
    const parts = name.match(/^(.*?)\s+by\s+(.*?)((?:,\s*(?:19|20)\d\d)*)$/i);
    if (parts) parts[3] = (parts[3].match(/(?:19|20)\d\d/) || [])[0];
    const address = clean(decode(m[2].replace(/<h4[\s\S]*?<\/h4>/, "").replace(/<a[\s\S]*?<\/a>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+or\s*\.?\s*$/i, "").replace(/^\s*or\s*\.?\s*$/i, "")) || null;
    const profile = (m[2].match(/href="([^"]*\/gallery\/[^"]*)"/) || [])[1];
    if (parts) parts[2] = parts[2].replace(/,?\s*(?:installed\s*)?(?:19|20)\d\d\b[\s\S]*$/i, "");
    out.push({
      title: parts ? clean(parts[1]) : name, artists: parts ? splitArtists(parts[2]) : [], type: "Public art", year: parts && parts[3] ? Number(parts[3]) : year(name),
      materials: null, dimensions: null, lat: Number(attr("marker-lat")), lng: Number(attr("marker-long")),
      place: address ? address.replace(/,?\s*New Zealand\.?$/, "") : null, status: null, wikidata: null,
      sources: [src("Coastal Arts Trail", profile ? (profile.startsWith("//") ? "https:" + profile : profile) : page)],
    });
  }
  return out.filter((r) => r.lat && r.lng);
}

// ── Run ──────────────────────────────────────────────────────────────────────
const got = {};
for (const [k, fn] of Object.entries({ publicart: publicArtNz, auckland, graffiato, boon, myMaps, newPlymouth, nzta,
  wcc: wellingtonMurals, rotorua, npStreet: newPlymouthStreetArt, gore, swdc: southWairarapa, whanganui, kaikoura, coastal: coastalArtsTrail, pncc: palmerstonNorth, wst: wellingtonSculptureTrust, outdoor: outdoorArt,
  wts: watchThisSpace })) {
  try { got[k] = await fn(); console.log(`${k}: ${got[k].length}`); }
  catch (e) { got[k] = []; console.log(`${k}: FAILED (${e.message})`); }
}
const MORE = () => [got.wst, got.wcc, got.rotorua, got.pncc, got.npStreet, got.coastal, got.whanganui, got.kaikoura, got.swdc, got.gore];
const facts = merge([got.publicart, got.auckland, got.wts, got.newPlymouth, ...MORE(), got.graffiato, got.boon, got.myMaps, got.nzta, got.outdoor]).filter(inNZ);
writeFileSync(join(DATA, "nz-facts-art.json"), JSON.stringify({
  generated: new Date().toISOString(),
  note: "Facts only, from sources that state no licence. No photographs or descriptions. Each record links back to its source. See docs/nz-public-art-sources.md.",
  artworks: facts,
}));

// Combine with the open dataset. Best-described sources first; OpenStreetMap fills the rest.
const open = JSON.parse(readFileSync(join(DATA, "nz-open-art.json"), "utf8"));
const osmFirst = open.artworks.filter((r) => r.sources[0].name === "OpenStreetMap");
const restOpen = open.artworks.filter((r) => r.sources[0].name !== "OpenStreetMap");
const all = merge([restOpen.filter((r) => r.sources[0].name === "Wikidata"), got.publicart, got.auckland,
  restOpen.filter((r) => r.sources[0].name !== "Wikidata"), got.wts, got.newPlymouth, ...MORE(), got.graffiato, got.boon, got.myMaps, got.nzta, got.outdoor, osmFirst])
  .filter(inNZ)
  .map(({ id, ...r }, i) => ({ id: `art-${i + 1}`, ...r }));

const names = [...new Set(all.flatMap((r) => r.sources.map((s) => s.name)))];
const counts = Object.fromEntries(names.map((n) => [n, all.filter((r) => r.sources.some((s) => s.name === n)).length]).sort((a, b) => b[1] - a[1]));
writeFileSync(join(DATA, "nz-public-art.json"), JSON.stringify({
  generated: new Date().toISOString(),
  note: "Open data (see nz-open-art.json for its licences) combined with facts from sources that state no licence (nz-facts-art.json). Facts only: no photographs or descriptions.",
  counts,
  artworks: all,
}));
console.log(`\n${facts.length} works from unlicensed sources; ${all.length} works on the map after merging`);
console.log(counts);
