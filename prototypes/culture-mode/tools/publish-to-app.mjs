// Copies the Culture Mode prototype into the app, where /partners/apple shows it:
//   public/culture-mode/  →  https://patronage.nz/culture-mode/index.html
//
//   node prototypes/culture-mode/tools/publish-to-app.mjs
//
// Re-run after changing the prototype. Only what the demo needs is copied: the
// collection data (without photo links for works whose photos aren't copied) and
// the photos of the works in content.js.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const src = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(src, "..", "..", "public", "culture-mode");

const ctx = {};
vm.createContext(ctx);
vm.runInContext(readFileSync(join(src, "content.js"), "utf8") + "\n;this.C = { WORKS };", ctx);
const featured = new Set(ctx.C.WORKS.map((w) => w.provenance && w.provenance.sourceId).filter(Boolean));

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "data", "images"), { recursive: true });
for (const f of ["index.html", "content.js", "routing.js"]) cpSync(join(src, f), join(out, f));
cpSync(join(src, "data", "routes.json"), join(out, "data", "routes.json"));

const art = JSON.parse(readFileSync(join(src, "data", "auckland-public-art.json"), "utf8"));
let photos = 0;
for (const a of art.artworks) {
  if (!featured.has(a.source_id)) { a.image_links = []; continue; }
  for (const l of a.image_links) {
    if (!l.file || !existsSync(join(src, "data", l.file))) continue;
    mkdirSync(dirname(join(out, "data", l.file)), { recursive: true });
    cpSync(join(src, "data", l.file), join(out, "data", l.file));
    photos++;
  }
}
writeFileSync(join(out, "data", "auckland-public-art.json"), JSON.stringify(art));
console.log(`Published to public/culture-mode: ${art.artworks.length} collection records, ${photos} photos of ${featured.size} works.`);
