// Pre-computes every walking route the Culture Mode demo can need, so the
// presentation runs without live routing. Writes data/routes.json.
//
//   node prototypes/culture-mode/tools/precompute-routes.mjs
//
// Routes: FOSSGIS OSRM foot router (routing.openstreetmap.de), OpenStreetMap data.
// Its policy allows at most one request per second, so this waits between calls.
// Re-run whenever content.js changes a coordinate.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(readFileSync(join(root, "routing.js"), "utf8"), ctx);
vm.runInContext(readFileSync(join(root, "content.js"), "utf8") + "\n;this.C = { DEMO_CONFIG, WORKS, DESTS };", ctx);
const { DEMO_CONFIG, WORKS, DESTS } = ctx.C;

const points = ctx.demoPoints(DEMO_CONFIG, WORKS, DESTS);
const pairs = [];
for (const a of points) for (const b of points) if (a !== b) pairs.push([a, b]);

// Keep routes already saved for these points; only ask the router for the missing ones
let saved = {};
try { saved = JSON.parse(readFileSync(join(root, "data", "routes.json"), "utf8")).routes || {}; } catch (e) {}
const out = {};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
for (const [i, [a, b]] of pairs.entries()) {
  if (saved[ctx.routeKey(a, b)]) { out[ctx.routeKey(a, b)] = saved[ctx.routeKey(a, b)]; continue; }
  const t0 = Date.now();
  try {
    const res = await fetch(ctx.routerUrl(a, b), { headers: { "User-Agent": "culture-mode-prototype/1.0 (route precompute)" } });
    const route = ctx.parseRoute(a, b, await res.json());
    if (route) out[ctx.routeKey(a, b)] = route;
    else failed++;
  } catch (e) {
    failed++;
    console.error(`  ${ctx.routeKey(a, b)}: ${e.message}`);
  }
  process.stdout.write(`\r${i + 1}/${pairs.length} routes`);
  await wait(Math.max(0, 1100 - (Date.now() - t0)));
}

writeFileSync(join(root, "data", "routes.json"), JSON.stringify({
  source: "FOSSGIS OSRM foot router (routing.openstreetmap.de), OpenStreetMap data © OpenStreetMap contributors (ODbL)",
  computed_at: new Date().toISOString(),
  count: Object.keys(out).length,
  routes: out
}));
console.log(`\nSaved ${Object.keys(out).length} routes${failed ? `, ${failed} failed` : ""}.`);
if (failed) process.exitCode = 1;
