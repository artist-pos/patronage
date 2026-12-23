#!/usr/bin/env node
/**
 * Every server action and route handler is a public endpoint: anyone can call
 * it with any arguments, whatever the UI shows. This check fails when one
 * reaches no recognised check of who is calling.
 *
 * Passes when the function (or a local helper it calls) does one of:
 *   - an auth check: requireUser / requireAdmin / adminError / isAdmin /
 *     isAdminViewer / canActForProfile / getActingOrg / requireOrg /
 *     auth.getUser / getServerUser / getViewer
 *   - a machine check: CRON_SECRET, a Stripe webhook signature
 *   - a capability check: a token lookup, a rate limit
 * or carries a `// public: <why>` comment in the three lines above it.
 *
 * Usage: node scripts/security/check-guards.mjs [srcDir]
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] ?? "src");

const CHECK = new RegExp(
  [
    "requireUser\\(", "requireAdmin\\(", "adminError\\(", "isAdmin\\(", "isAdminViewer\\(",
    "canActForProfile\\(", "getActingOrg\\(", "requireOrg\\(", "auth\\.getUser\\(",
    "getServerUser\\(", "getViewer\\(", "CRON_SECRET", "constructEvent\\(",
    "checkRateLimit\\(", "verifyWebhook\\(", "verifySignature\\(", "getInviteByToken\\(", "verifyToken", "validateToken", "getTokenRow", "resolveToken",
    "\\.eq\\(\\s*[\"'](?:claim_token|token|share_token|unsubscribe_token|digest_unsubscribe_token)[\"']",
  ].join("|"),
);
const PUBLIC = /\/\/\s*public:/;
const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Top-level-ish functions with their bodies (until the next function starts). */
function functions(text) {
  const re = /(export\s+)?(?:async\s+)?function\s+(\w+)\s*\(|(export\s+)?const\s+(\w+)\s*=\s*(?:cache\()?async\s*\(/g;
  const found = [];
  let m;
  while ((m = re.exec(text))) {
    found.push({ name: m[2] ?? m[4], exported: !!(m[1] ?? m[3]), start: m.index });
  }
  return found.map((f, i) => ({
    ...f,
    body: text.slice(f.start, i + 1 < found.length ? found[i + 1].start : text.length),
    before: text.slice(0, f.start).split("\n").slice(-4).join("\n"),
  }));
}

const problems = [];

for (const file of walk(root)) {
  const text = fs.readFileSync(file, "utf8");
  const rel = path.relative(process.cwd(), file).replaceAll("\\", "/");
  const isActionFile = /^\s*(\/\/[^\n]*\n\s*)*["']use server["']/.test(text);
  const isRoute = /[\\/]route\.tsx?$/.test(file);
  const fns = functions(text);
  if (fns.length === 0) continue;

  // Helpers that perform a check, followed through up to three hops.
  const guarded = new Set();
  for (let pass = 0; pass < 4; pass++) {
    for (const f of fns) {
      if (guarded.has(f.name)) continue;
      if (CHECK.test(f.body) || [...guarded].some((g) => new RegExp(`\\b${g}\\(`).test(f.body))) guarded.add(f.name);
    }
  }

  for (const f of fns) {
    const inlineAction = /^[^{]*\{\s*["']use server["']/.test(f.body);
    const endpoint =
      (isActionFile && f.exported) ||
      inlineAction ||
      (isRoute && f.exported && HTTP_METHODS.has(f.name));
    if (!endpoint) continue;
    if (guarded.has(f.name) || PUBLIC.test(f.before)) continue;
    problems.push(`${rel}: ${f.name}`);
  }
}

if (problems.length) {
  console.error(`Unguarded endpoints (${problems.length}). Add a check, or a "// public: <why>" comment above:\n`);
  for (const p of problems.sort()) console.error("  " + p);
  process.exit(1);
}
console.log("check-guards: every server action and route handler checks its caller.");
