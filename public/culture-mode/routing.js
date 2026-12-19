/* Walking routes: shared by the page (index.html) and tools/precompute-routes.mjs.
   Routes come from the FOSSGIS OSRM foot router (routing.openstreetmap.de),
   OpenStreetMap data. A route is { coords: [[lng,lat]...], steps: [{at, type, mod, name}], from, to }. */

const ROUTER_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/driving/";

/* One key per ordered pair of points, rounded to ~1 m */
function routeKey(a, b) {
  const r = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  return `${r(a)}>${r(b)}`;
}

function routerUrl(a, b) {
  return `${ROUTER_URL}${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson&steps=true`;
}

function havMetres(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/* Turn the router's answer into a route, or null if it has none */
function parseRoute(a, b, json) {
  const r = json && json.routes && json.routes[0];
  if (!r || !r.geometry || r.geometry.coordinates.length < 2) return null;
  const steps = []; let acc = havMetres(a, r.geometry.coordinates[0]);
  for (const leg of r.legs) for (const s of leg.steps) {
    steps.push({ at: Math.round(acc * 10) / 10, type: s.maneuver.type, mod: s.maneuver.modifier || "straight", name: s.name || "" });
    acc += s.distance;
  }
  return { coords: [a, ...r.geometry.coordinates, b], steps, from: a, to: b };
}

/* Every ordered pair of points the demo can route between */
function demoPoints(config, works, dests) {
  const pts = [config.origin.coords, ...works.map((w) => w.coords), ...dests.map((d) => d.coords)];
  const seen = new Set();
  return pts.filter((p) => { const k = routeKey(p, p); if (seen.has(k)) return false; seen.add(k); return true; });
}
