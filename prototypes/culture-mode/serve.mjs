import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Local only by default. HOST=0.0.0.0 makes it reachable from other devices on your Wi-Fi.
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT) || 4801;
const root = "D:/patronage-app/prototypes/culture-mode";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = path.normalize(path.join(root, p === "/" ? "index.html" : p));
  if (!file.startsWith(path.normalize(root))) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(buf);
  });
}).listen(PORT, HOST, () => {
  console.log(`Serving on http://${HOST}:${PORT}`);
  // HOST=0.0.0.0 opens it to the local network (for testing on a phone): list the addresses
  if (HOST === "0.0.0.0") {
    for (const list of Object.values(os.networkInterfaces()))
      for (const a of list || []) if (a.family === "IPv4" && !a.internal) console.log(`  on your network: http://${a.address}:${PORT}`);
  }
});
