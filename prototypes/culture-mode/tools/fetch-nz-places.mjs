// Fetches New Zealand's regions (admin_level 4), districts / territorial authorities (admin_level 6) and
// named places (city, town, village, hamlet, suburb, locality) from OpenStreetMap via Overpass (ODbL).
// Saves to data/validation/osm-*.json (git-ignored size permitting); re-runs use the saved copies.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../data/validation");
mkdirSync(OUT, { recursive: true });
const UA = "nz-public-art-map/0.1";
const NZ = `area["ISO3166-1"="NZ"][admin_level=2]->.nz;`;
const queries = {
  regions: `[out:json][timeout:300];${NZ}rel(area.nz)["boundary"="administrative"]["admin_level"="4"];out geom;`,
  districts: `[out:json][timeout:300];${NZ}rel(area.nz)["boundary"="administrative"]["admin_level"="6"];out geom;`,
  places: `[out:json][timeout:300];${NZ}node(area.nz)["place"~"^(city|town|village|hamlet|suburb|quarter|neighbourhood|locality)$"]["name"];out;`,
};
for (const [name, q] of Object.entries(queries)) {
  const file = join(OUT, `osm-${name}.json`);
  if (existsSync(file)) { console.log(name, "cached"); continue; }
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
    const text = await r.text();
    if (r.ok && text.startsWith("{")) { writeFileSync(file, text); console.log(name, Math.round(text.length / 1e6) + " MB", JSON.parse(text).elements.length, "elements"); break; }
    console.log(name, "attempt", attempt, r.status, text.slice(0, 80));
    await new Promise((res) => setTimeout(res, 30000));
  }
}
