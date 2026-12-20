// Validates data/nz-public-art.json before it moves into Supabase: field completeness, coordinates,
// likely duplicates, type and status vocabularies, and how much rests on each source.
// Writes data/validation/profile.json. Read-only on the dataset.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { artworks: A } = JSON.parse(readFileSync(join(ROOT, "data/nz-public-art.json"), "utf8"));
const OUT = join(ROOT, "data/validation");
mkdirSync(OUT, { recursive: true });

const pct = (n) => `${n} (${Math.round((n / A.length) * 100)}%)`;
const has = (v) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length);
const fields = ["title", "artists", "type", "year", "materials", "dimensions", "place", "status", "wikidata"];
const completeness = Object.fromEntries(fields.map((f) => [f, pct(A.filter((a) => has(a[f])).length)]));
const untitled = A.filter((a) => !has(a.title) || /^untitled\b/i.test(a.title)).length;

// Coordinates: NZ mainland and near islands, plus Chathams (which cross 180°).
const inNZ = (a) => (a.lat >= -47.5 && a.lat <= -34 && a.lng >= 166 && a.lng <= 178.8) || (a.lat >= -44.5 && a.lat <= -43.5 && a.lng >= -177 && a.lng <= -176);
const badCoords = A.filter((a) => typeof a.lat !== "number" || typeof a.lng !== "number" || !inNZ(a));
const lowPrecision = A.filter((a) => [a.lat, a.lng].some((v) => (String(v).split(".")[1] || "").length < 4));
// Many works on one exact point usually means a geocoded suburb or town centroid, not the work's spot.
const byPoint = new Map();
for (const a of A) { const k = `${a.lat},${a.lng}`; byPoint.set(k, (byPoint.get(k) || 0) + 1); }
const stacked = [...byPoint.entries()].filter(([, n]) => n >= 3);
const stackedWorks = stacked.reduce((s, [, n]) => s + n, 0);

// Likely duplicates the merge missed: same normalised title within 60 m, or same artist within 15 m.
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const metres = (p, q) => Math.hypot((p.lng - q.lng) * 111320 * Math.cos((p.lat * Math.PI) / 180), (p.lat - q.lat) * 110540);
const cells = new Map();
const cell = (a) => `${Math.floor(a.lat * 500)},${Math.floor(a.lng * 500)}`;
for (const a of A) { const k = cell(a); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(a); }
const dupes = [];
for (const a of A) {
  const [cy, cx] = cell(a).split(",").map(Number);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const b of cells.get(`${cy + dy},${cx + dx}`) || []) {
    if (b.id <= a.id) continue;
    const d = metres(a, b), t = norm(a.title), u = norm(b.title);
    const sameTitle = t && t === u && !/^untitled/.test(t) && d < 60;
    const sameArtist = a.artists.length && b.artists.some((x) => a.artists.map(norm).includes(norm(x))) && d < 15;
    if (sameTitle || sameArtist) dupes.push({ a: a.id, b: b.id, m: Math.round(d), why: sameTitle ? "title" : "artist", ta: a.title, tb: b.title, src: [a.sources[0].name, b.sources[0].name] });
  }
}

// Grade each pair: same title = strong; one side untitled with a shared artist = probable; two different
// titles by the same artist close together = review (often neighbouring works, sometimes one work named twice).
const byId = new Map(A.map((a) => [a.id, a]));
for (const d of dupes) {
  const ta = norm(byId.get(d.a).title), tb = norm(byId.get(d.b).title);
  const blank = (t) => !t || /^untitled/.test(t);
  d.grade = d.why === "title" ? "strong" : blank(ta) || blank(tb) || ta.includes(tb) || tb.includes(ta) ? "probable" : "review";
  d.sameSource = d.src[0] === d.src[1];
}
const OPEN = /CC0|CC BY 4|ODbL/;
const openBacked = A.filter((a) => a.sources.some((s) => OPEN.test(s.licence || ""))).length;

const tally = (key) => { const m = new Map(); for (const a of A) { const v = has(a[key]) ? String(a[key]).trim() : "(none)"; m.set(v, (m.get(v) || 0) + 1); } return [...m.entries()].sort((x, y) => y[1] - x[1]); };
const types = tally("type"), statuses = tally("status");
const years = A.filter((a) => has(a.year));
const badYears = years.filter((a) => !(Number(a.year) >= 1840 && Number(a.year) <= 2026));

// Dependence on each source: how many works rest on it alone.
const only = new Map(), any = new Map();
for (const a of A) { const names = [...new Set(a.sources.map((s) => s.name))]; for (const n of names) any.set(n, (any.get(n) || 0) + 1); if (names.length === 1) only.set(names[0], (only.get(names[0]) || 0) + 1); }
const sources = [...any.entries()].sort((x, y) => y[1] - x[1]).map(([n, c]) => ({ source: n, works: c, onlySource: only.get(n) || 0, licence: A.find((a) => a.sources.some((s) => s.name === n)).sources.find((s) => s.name === n).licence }));

const profile = {
  total: A.length, completeness, untitled,
  coords: { outsideNZ: badCoords.length, outsideNZSample: badCoords.slice(0, 10).map((a) => [a.id, a.title, a.lat, a.lng]), lowPrecision: lowPrecision.length, stackedPoints: stacked.length, stackedWorks, worstStacks: stacked.sort((x, y) => y[1] - x[1]).slice(0, 8) },
  duplicates: { count: dupes.length, strong: dupes.filter((d) => d.grade === "strong").length, probable: dupes.filter((d) => d.grade === "probable").length, review: dupes.filter((d) => d.grade === "review").length, withinOneSource: dupes.filter((d) => d.sameSource).length, sample: dupes.filter((d) => d.grade !== "review").slice(0, 15) },
  openBacked,
  types: { distinct: types.length, top: types.slice(0, 25) },
  statuses: { distinct: statuses.length, all: statuses },
  years: { present: years.length, outOfRange: badYears.map((a) => [a.id, a.title, a.year]).slice(0, 15) },
  sources,
};
writeFileSync(join(OUT, "profile.json"), JSON.stringify(profile, null, 1));
writeFileSync(join(OUT, "duplicates.json"), JSON.stringify(dupes, null, 1));
console.log(JSON.stringify({ ...profile, duplicates: { ...profile.duplicates, sample: profile.duplicates.sample.slice(0, 6) }, statuses: profile.statuses.all.slice(0, 30), types: profile.types.top.slice(0, 20) }, null, 1));
