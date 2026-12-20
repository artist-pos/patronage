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

// ── Run ──────────────────────────────────────────────────────────────────────
const got = {};
for (const [k, fn] of Object.entries({ publicart: publicArtNz, auckland, graffiato, boon, myMaps, newPlymouth, nzta, wts: watchThisSpace })) {
  try { got[k] = await fn(); console.log(`${k}: ${got[k].length}`); }
  catch (e) { got[k] = []; console.log(`${k}: FAILED (${e.message})`); }
}
const facts = merge([got.publicart, got.auckland, got.wts, got.newPlymouth, got.graffiato, got.boon, got.myMaps, got.nzta]).filter(inNZ);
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
  restOpen.filter((r) => r.sources[0].name !== "Wikidata"), got.wts, got.newPlymouth, got.graffiato, got.boon, got.myMaps, got.nzta, osmFirst])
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
