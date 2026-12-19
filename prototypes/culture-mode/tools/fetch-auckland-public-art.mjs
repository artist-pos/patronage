// Pulls every artwork listed on aucklandpublicart.com (Auckland Council's public art
// collection) into data/auckland-public-art.json.
//
// Keeps the facts (title, artist, date, medium, place, coordinates, credit) plus links
// to the source page and images. Photos and written descriptions stay on the council's
// site: we link to them rather than copying them.
//
// Run: node prototypes/culture-mode/tools/fetch-auckland-public-art.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://ysl5u711s8.execute-api.ap-southeast-2.amazonaws.com/prod/artwork-query";
const SITE = "https://www.aucklandpublicart.com";
// The API's paging isn't stable between calls (pages overlap), so ask for everything at once.
const PAGE = 1000;
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "data", "auckland-public-art.json");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : s) || null;

async function page(from) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json", origin: SITE, referer: `${SITE}/search` },
      body: JSON.stringify({ phrase: "", filters: [], size: "medium", paging: { from, size: PAGE } }),
    });
    if (res.ok) return res.json();
    console.warn(`  page ${from}: HTTP ${res.status}, retrying`);
    await sleep(1500 * attempt);
  }
  throw new Error(`Failed at offset ${from}`);
}

const first = await page(0);
const total = first.total.value;
let items = first.items;
console.log(`${total} artworks listed`);
for (let from = PAGE; from < total; from += PAGE) {
  await sleep(600); // be gentle
  const p = await page(from);
  items = items.concat(p.items);
  console.log(`  ${items.length}/${total}`);
}

const seen = new Set();
const records = [];
for (const a of items) {
  if (seen.has(a.id)) continue;
  seen.add(a.id);
  const lat = a.location && Number(a.location.lat), lon = a.location && Number(a.location.lon);
  records.push({
    id: `akl-${a.id}`,
    source_id: a.id,
    title: clean(a.title),
    artists: (Array.isArray(a.artist) ? a.artist : [a.artist]).map(clean).filter(Boolean),
    date: clean(a.date),
    medium: clean(a.medium),
    dimensions: clean(a.dimensions),
    credit: clean(a.credit),
    address: clean(a.address),
    local_board: clean(a.board),
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    topics: a.topics || [],
    has_description: Boolean(a.description && a.description.trim()),
    image_links: (a.images || []).map((i) => ({ url: i.url, caption: clean(i.caption) })),
    source_url: `${SITE}/artworks/${a.id}`,
  });
}
records.sort((x, y) => (x.title || "").localeCompare(y.title || ""));

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({
  source: "Auckland Council public art collection — aucklandpublicart.com",
  fetched_at: new Date().toISOString(),
  note: "Facts and links only. Photos and descriptions remain on the source site; check reuse with Auckland Council before copying them.",
  count: records.length,
  artworks: records,
}, null, 2));

const located = records.filter((r) => r.lat != null).length;
console.log(`Saved ${records.length} artworks (${located} with coordinates) to ${out}`);
