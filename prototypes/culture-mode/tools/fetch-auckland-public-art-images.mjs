// Downloads the photos for every artwork in data/auckland-public-art.json into
// data/images/<source_id>/<n>.jpg and records the local path on each image link.
//
// Photos belong to Auckland Council and their photographers: fine for an internal
// demo, but get the council's OK before showing them outside Patronage.
//
// Run after fetch-auckland-public-art.mjs:
//   node prototypes/culture-mode/tools/fetch-auckland-public-art-images.mjs
// Re-running skips files already downloaded.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SIZE = "large"; // medium ≈ 800px, large ≈ 1600px, xlarge is ~5x the bytes of large
const CONCURRENCY = 4;
const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, "..", "data");
const jsonPath = path.join(dataDir, "auckland-public-art.json");
const imgDir = path.join(dataDir, "images");

const db = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
const jobs = [];
for (const a of db.artworks) {
  a.image_links.forEach((img, n) => {
    const rel = `images/${a.source_id}/${n + 1}.jpg`;
    jobs.push({ img, rel, file: path.join(dataDir, rel) });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function download(job) {
  if (fs.existsSync(job.file) && fs.statSync(job.file).size > 0) { job.img.file = job.rel; return "skip"; }
  const candidates = [job.img.url.replace("/medium/", `/${SIZE}/`), job.img.url];
  for (const url of candidates) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(url);
        const type = res.headers.get("content-type") || "";
        if (res.ok && type.startsWith("image/")) {
          const buf = Buffer.from(await res.arrayBuffer());
          fs.mkdirSync(path.dirname(job.file), { recursive: true });
          fs.writeFileSync(job.file, buf);
          job.img.file = job.rel;
          return buf.length;
        }
        if (res.status === 404) break;
      } catch (e) {}
      await sleep(800 * attempt);
    }
  }
  return "fail";
}

let done = 0, bytes = 0, skipped = 0;
const failed = [];
const queue = [...jobs];
await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
  while (queue.length) {
    const job = queue.shift();
    const r = await download(job);
    if (r === "skip") skipped++;
    else if (r === "fail") failed.push(job.img.url);
    else bytes += r;
    if (++done % 100 === 0) console.log(`  ${done}/${jobs.length}`);
    await sleep(100); // be gentle
  }
}));

db.images_fetched_at = new Date().toISOString();
db.images_note = "Local copies of the source site's photos (Auckland Council). Internal use only until reuse is cleared.";
fs.writeFileSync(jsonPath, JSON.stringify(db, null, 2));
console.log(`Done: ${jobs.length - failed.length - skipped} downloaded (${(bytes / 1048576).toFixed(1)} MB), ${skipped} already present, ${failed.length} failed`);
if (failed.length) console.log(failed.slice(0, 10).join("\n"));
