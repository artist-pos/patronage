// Shared helpers for the public art collectors: cleaning values and merging the same
// work found in more than one source.

export const UA = { "User-Agent": "nz-public-art-map/0.1 (concept prototype)" };

export async function getJson(url, init = {}) {
  return JSON.parse(await getText(url, init));
}

export async function getText(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url.slice(0, 80)}`);
      return await r.text();
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((res) => setTimeout(res, 5000 * attempt));
    }
  }
}

export const clean = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : s) || null;

export const year = (v) => {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Math.abs(v) > 3000 ? new Date(v).getUTCFullYear() : v;
  const m = String(v).match(/\b(1[6-9]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : null;
};

// Iwi and other affiliations in brackets stay out of the name: "Sandy Adsett (Ngāti Pahauwera, Ngāti Kahungunu)"
export const splitArtists = (s) =>
  s ? String(s).replace(/[\u200b\ufeff]/g, "").replace(/\s*\([^)]*\)/g, "").split(/\s*(?:;|\s&\s|\band\b|,\s(?=[A-Z]))\s*/).map(clean)
    .filter((a) => a && !/^(unknown|anonymous|n\/?a|\?|artist name|editor|various( artists)?|multiple artists|artist unknown|unknown others)$/i.test(a)) : [];

export const decode = (s) =>
  s == null ? s : String(s).replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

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

const FIELDS = ["title", "type", "year", "materials", "dimensions", "place", "status", "wikidata"];
function absorb(into, r) {
  for (const k of FIELDS) if (into[k] == null && r[k] != null) into[k] = r[k];
  for (const a of r.artists) if (!into.artists.some((x) => norm(x) === norm(a))) into.artists.push(a);
  for (const s of r.sources) if (!into.sources.some((x) => x.name === s.name && x.url === s.url)) into.sources.push(s);
}

/** Lists in priority order: the first record found for a work supplies its fields. */
export function merge(lists) {
  const out = [];
  const byQid = new Map();
  const grid = new Map();
  const cell = (r) => [Math.floor(r.lat / 0.002), Math.floor(r.lng / 0.002)];
  for (const list of lists) for (const r of list) {
    let hit = r.wikidata ? byQid.get(r.wikidata) : null;
    if (!hit) {
      const [cy, cx] = cell(r);
      search: for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
        for (const o of grid.get(`${cy + dy}:${cx + dx}`) || [])
          if (!o.sources.some((s) => r.sources.some((t) => t.name === s.name)) && metres(o, r) < 40 && similar(o.title, r.title)) { hit = o; break search; }
    }
    if (hit) { absorb(hit, r); if (r.wikidata) byQid.set(r.wikidata, hit); continue; }
    const rec = { ...r, artists: [...r.artists], sources: [...r.sources] };
    out.push(rec);
    if (rec.wikidata) byQid.set(rec.wikidata, rec);
    const k = cell(rec).join(":"); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(rec);
  }
  return out;
}

/** The islands of Aotearoa (drops the Realm and stray points). */
export const inNZ = (r) => r.lat < -33 && r.lat > -48 && r.lng > 165 && r.lng < 179.9;
