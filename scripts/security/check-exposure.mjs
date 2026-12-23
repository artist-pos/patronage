#!/usr/bin/env node
/**
 * The exposure contract: what the public API may read from profiles and
 * opportunities is written down in three places that must agree.
 *
 *   src/lib/columns.ts            PUBLIC_* lists the app selects, PRIVATE_* lists it strips
 *   supabase/migrations/*.sql     the latest "grant select (...) on public.profiles" and
 *                                 the opportunity claim-column exclusion list
 *
 * Fails when a private field appears in a public list, when the app selects a
 * profile column the database doesn't grant (the query would fail), or when
 * the database grants a column the app treats as private.
 *
 * A new public profile column needs: the column in PUBLIC_PROFILE_COLUMNS AND
 * a migration that re-issues the grant with it. A new private one goes in
 * PRIVATE_PROFILE_FIELDS and stays out of the grant.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const columnsTs = fs.readFileSync(path.join(root, "src/lib/columns.ts"), "utf8");

function listAfter(name) {
  const start = columnsTs.indexOf(`export const ${name}`);
  if (start < 0) throw new Error(`${name} not found in columns.ts`);
  const open = columnsTs.indexOf("[", start);
  const close = columnsTs.indexOf("]", open);
  return [...columnsTs.slice(open, close).matchAll(/["']([a-z0-9_]+)["']/g)].map((m) => m[1]);
}

const publicProfile = listAfter("PUBLIC_PROFILE_COLUMNS");
const privateProfile = listAfter("PRIVATE_PROFILE_FIELDS");
const publicOpp = listAfter("PUBLIC_OPPORTUNITY_COLUMNS");
const privateOpp = listAfter("PRIVATE_OPPORTUNITY_FIELDS");

const migDir = path.join(root, "supabase/migrations");
const migrations = fs.readdirSync(migDir).filter((f) => /^\d+_.*\.sql$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
let grantProfile = null;
let grantFrom = null;
let oppExcluded = null;
for (const f of migrations) {
  const sql = fs.readFileSync(path.join(migDir, f), "utf8");
  for (const m of sql.matchAll(/grant\s+select\s*\(([^)]*)\)\s*on\s+(?:public\.)?profiles\s+to\s+anon/gi)) {
    grantProfile = m[1].split(",").map((s) => s.trim().replace(/"/g, "")).filter(Boolean);
    grantFrom = f;
  }
  const ex = sql.match(/table_name\s*=\s*'opportunities'[\s\S]*?column_name\s+not\s+in\s*\(([^)]*)\)/i);
  if (ex) oppExcluded = [...ex[1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
}

const problems = [];
const overlap = (a, b, what) => {
  const bad = a.filter((c) => b.includes(c));
  if (bad.length) problems.push(`${what}: ${bad.join(", ")}`);
};

overlap(publicProfile, privateProfile, "Private profile fields in PUBLIC_PROFILE_COLUMNS");
overlap(publicOpp, privateOpp, "Private opportunity fields in PUBLIC_OPPORTUNITY_COLUMNS");

if (!grantProfile) problems.push("No column grant on public.profiles found in migrations");
else {
  const missing = publicProfile.filter((c) => !grantProfile.includes(c));
  if (missing.length) problems.push(`App selects profile columns the database doesn't grant (${grantFrom}): ${missing.join(", ")}`);
  overlap(grantProfile, privateProfile, `Database grants private profile fields (${grantFrom})`);
}
if (!oppExcluded) problems.push("No opportunity claim-column exclusion found in migrations");
else {
  const notExcluded = privateOpp.filter((c) => !oppExcluded.includes(c));
  if (notExcluded.length) problems.push(`Private opportunity fields still granted to the public API: ${notExcluded.join(", ")}`);
  overlap(publicOpp, oppExcluded, "App selects opportunity columns the database withholds");
}

if (problems.length) {
  console.error("Exposure contract broken:\n");
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`check-exposure: ${publicProfile.length} public profile and ${publicOpp.length} public opportunity columns agree with ${grantFrom}.`);
