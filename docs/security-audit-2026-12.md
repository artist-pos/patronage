# Patronage security audit and target architecture

23 December 2026. Covers the Next.js app, the Supabase database (live, read-only checks as an anonymous visitor), storage, dependencies and configuration. The scraper and third-party dashboards (Vercel, Stripe, Resend, GitHub account settings) were not audited.

> **Do not push this file to GitHub until the P0 items are fixed.** It describes working attacks against the live site.

---

## 0. Fix status (23 December 2026)

Every finding below is fixed in code. The database half takes effect when migration `244_security_hardening.sql` is run, which must happen **after** the code is deployed: the new code works with both the old and new database, and the old code does not work with the new database.

| Finding | Status |
|---|---|
| P0-1 Profile columns readable | Fixed: column grants (244 §4), the app reads public column lists and private fields through the server after an ownership check |
| P0-2 Self-promotion to admin | Fixed: `protect_profile_columns` trigger (244 §2), changes logged and emailed |
| P0-3 Admin actions unguarded | Fixed: `requireAdmin` / `adminError` on every admin action; `npm run check:guards` in CI keeps it so |
| P0-4 Upload route writes anywhere | Fixed: bucket allowlist, ownership check, size cap, rate limit |
| P1-1 Provenance rewritable | Fixed: artwork trigger (244 §6), provenance link policies (244 §6b), conditional ownership moves |
| P1-2 Email lookup open | Fixed: definer functions closed by default (244 §10) |
| P1-3 Public buckets with private documents | Fixed: owner-folder policies and MIME allowlists (244 §11) |
| P1-4 Open URL fetcher | Fixed: sign-in or tight IP limits, `safeFetch` blocks private addresses |
| P1-5 Next.js advisory | Fixed: next 16.5.3, sharp 0.35.6, `npm audit` clean (was 19 incl. 1 critical) |
| P2 hardening | Done: headers and CSP (report-only), security.txt, rate limits, admin MFA, audit log and alerts, CI checks |

Found and fixed while fixing the above:

- **Paid transfers accepted for free.** A buyer could accept a "sale" transfer request without paying. Only gifts can be accepted from a message now, and only from the current holder.
- **Forged transfer and system messages.** Users could write transfer or system messages directly. Now only the server can (244 §7).
- **Campaign storefront trusted the browser.** The free-claim action took any artwork id, and checkout took the price from the browser. Anyone could claim any available work free, or buy one for $1. Price, artist and availability are now read from the campaign on the server.
- **Provenance links for works the artist doesn't hold**, and collection claims over another collector's work.
- **Re-subscribing someone else** to the weekly digest through the subscribe form.
- **Open redirects** (`//evil.com` passed `startsWith("/")`) in sign-in, onboarding and user-written links.
- **PostgREST filter injection** through search boxes.
- **Blog editor open** to any signed-in user.
- **Unauthenticated public forms without limits** (enquiries, ownership claims, follow-ups, confirmation resends, sign-in).

Left to the account owner (cannot be done from code): see the list in the session summary. It covers checking Supabase API logs for past abuse of P0-1, MFA on every console, rotating the service-role key, `ADMIN_REQUIRE_MFA=true`, DMARC/SPF/DKIM, backups and PITR, log drains, and GitHub secret scanning and Dependabot.

---

## 1. Verdict

The foundations are sound: Stripe and Resend webhooks verify signatures, cron routes check `CRON_SECRET`, the service-role key never reaches the browser, no secrets are committed to git, and most server actions check who is calling. The weaknesses are in the gaps between layers. In several places the app assumes the database protects something and the database assumes the app does, so nothing does.

Four of the findings are a breach today, not a risk. Anyone on the internet can do them without an account, or with a free one.

---

## 2. Findings

Severity: **P0** = exploitable now, fix this week. **P1** = serious, fix this month. **P2** = hardening.

### P0-1. Every profile column is readable by anyone (confirmed live)

`profiles_select_public` (migration 001) is `using (true)` with no column restriction, so the public anon key returns every column of every profile. Confirmed against production as an anonymous visitor:

| Column | Rows exposed |
|---|---|
| `email` | 268 |
| `year_of_birth` | 43 |
| `is_minor = true` | 1 (a child, with birth year) |
| `stripe_account_id` | 8 |
| `cv_url` | 12 |
| `digest_unsubscribe_token` | 287 (anyone can unsubscribe anyone) |
| `email_verify_hash` | 38 |

Also exposed: `gst_number`, `signup_source*`, `invited_by_org_id`, `ui_prefs`, notification preferences, and `private_supporter`. That means a private supporter's real name and email sit next to the flag that is meant to hide them.

Under the NZ Privacy Act 2020 this is a privacy breach whether or not anyone has used it yet. Whether it is *notifiable* depends on whether serious harm is likely; the minor's record and the scrapeable email list weigh toward taking advice. Check the Supabase API logs for bulk `GET /rest/v1/profiles?select=*` requests from unfamiliar IPs (step 1 of the fix plan).

### P0-2. Any signed-in user can make themselves admin (schema confirmed; live policy not testable read-only)

`profiles_update_own_or_admin` (migration 001) lets a user update their own row with no column restriction and no protecting trigger. From the browser console on any signed-in page:

```js
supabase.from("profiles").update({ role: "admin" }).eq("id", myId)
```

`is_admin()` in SQL and `isAdmin()` in `src/lib/admin.ts` both trust `profiles.role`, so that one line gives full admin: RLS bypass via `is_admin()` policies, every `/admin` action, payouts, the CRM, outreach email. The same hole lets a user set `verified_at`, `is_spotlight`, `stripe_connect_status`, `email_verified_at`, `is_minor = false`, and so on.

### P0-3. Admin server actions with no admin check

Server actions are public POST endpoints. Their IDs ship in client JS, and hiding the page does not hide the action. These run with the service-role key:

| Action | File | Check today |
|---|---|---|
| `getClaimTokens` | `src/app/admin/claim-tokens/actions.ts:36` | **none**. Returns every claim token, i.e. the keys to take over any unclaimed artist profile |
| `getCRMContacts`, `getActivities` | `src/app/admin/crm/actions.ts:28,38` | **none**. Whole outreach CRM: names, emails, notes |
| `getOutreachHistory` | `src/app/admin/outreach/actions.ts:133` | **none**. Last 100 outreach emails with bodies |
| `createContact`, `updateContact`, `deleteContact`, `addActivity`, `importContactsFromCSV` | `src/app/admin/crm/actions.ts` | `assertAdmin()` only checks *signed in*, not admin |
| `sendScheduledNow` and other outreach sends | `src/app/admin/outreach/actions.ts:143` | signed in only. Any user can send email as Patronage |
| `sendSingleBulkInvite`, `trackClaimOpen` | `src/app/admin/opportunities/claim-actions.ts` | none. Sends claim-invite emails to any address |
| `searchArtistProfiles`, `getArtistProjects` | `src/app/admin/blog/actions.ts:26,38` | none (low impact: public data) |

### P0-4. Upload route writes anywhere in storage

`src/app/api/upload/image/route.ts` takes `bucket`, `path` and `upsert` from the form and uploads with the service-role key. Any signed-in user can overwrite another artist's portfolio images, organisation logos, opportunity images, Rabobank pilot files, or plant files in **private** buckets such as `provenance-signatures`. There is no size or pixel limit either, so a decompression-bomb image can tie up `sharp`.

### P1-1. Provenance can be rewritten by one party

`artworks_update_creator` / `artworks_update_owner` (migration 027) have no column protection. A creator can set `current_owner_id` to anyone, including taking back a sold work. An owner can set `creator_id` to themselves and claim authorship. CLAUDE.md says `creator_id` is immutable, but nothing in the database enforces that. For a platform whose record *is* provenance, this undermines the product's core promise.

`messages_update` (migration 011) similarly lets either participant edit *any* message in the conversation, including the other person's, and its `message_type`.

### P1-2. Email lookup open to the world (confirmed live)

`get_profiles_by_emails` (migration 082) is `SECURITY DEFINER`, reads `auth.users`, and answers anonymous callers (`200` as anon). Give it a list of emails and it says which have accounts and returns their names and usernames. Postgres grants `EXECUTE` to `PUBLIC` by default, and 16 definer functions never revoke it.

### P1-3. Public buckets holding private documents (confirmed live)

`cvs`, `submissions`, `documents`, `partner-proposals`, `provenance-assets` are public buckets. CVs carry phone numbers and home addresses; application submissions are meant for the reviewing organisation only. A public bucket means anyone with (or guessing) the path can read it, forever, with no log.

### P1-4. `/api/parse-opportunity` is open and fetches any URL

No sign-in required. It fetches any URL server-side (SSRF: internal hosts and cloud metadata addresses can be probed) and sends the result to Claude Sonnet on your API key. The rate limit is an in-memory map per serverless instance, so it barely slows a determined caller. It is a free, anonymous Claude proxy billed to you.

### P1-5. Next.js 16.1.6 has a critical advisory

`npm audit` (production deps): 1 critical, 12 high, 6 moderate. Next.js alone has 10+ advisories, including server-component DoS and a server-action CSRF bypass via `null` origin. `next@16.5.3` fixes them without a major version bump. Others (`dompurify`, `markdown-it`, `ws`, `sharp`, `papaparse`) mostly come through tiptap and build tooling.

### P2. Hardening

- **No Content-Security-Policy.** Headers are otherwise good (HSTS, nosniff, frame DENY). `X-XSS-Protection` is obsolete and can go.
- **Open redirect edge.** `destinationFor` in `src/app/auth/confirm/actions.ts:30` accepts `/\evil.com`, which browsers treat as `//evil.com`. `safeNext` in `src/app/auth/actions.ts` should be checked for the same.
- **16 `SECURITY DEFINER` functions without `SET search_path`**, including `is_admin` and `has_pending_transfer`.
- **Two definitions of admin.** SQL `is_admin()` means `role = 'admin'`; TS `isAdmin()` means `admin` or `owner`. They should be one thing, and not a column the user can write.
- **`/admin` middleware only checks signed-in.** Fine as long as every page and action checks the role itself, but P0-3 shows that slips.
- **Rate limiting** is per-instance memory on the Claude routes. A durable limiter already exists (`rate_limit_hit`, migration 191) but is not used everywhere.
- Migrations are run by hand, so the live database can drift from the files. Nothing checks that it hasn't.

---

## 3. Fix plan (P0 → P1)

Ordered so each step can ship on its own. SQL goes in new numbered migrations, run in the SQL Editor as usual.

1. **Check the logs first** (Supabase → Logs → API): look for anon `select=*` reads on `profiles` or calls to `rpc/get_profiles_by_emails` from unknown IPs since launch. That decides whether this is a notifiable breach.
2. **Close the profile columns.** Move private fields (`email`, `year_of_birth`, `is_minor`, `age_confirmed_adult`, `gst_number`, `stripe_*`, tokens and hashes, signup source, notification prefs) into a `profile_private` table with owner-only RLS, *or* (faster) `revoke select (col, …) on profiles from anon, authenticated` and read those columns server-side. Then rotate every `digest_unsubscribe_token` and `email_verify_hash`, since they have been public.
3. **Lock `role` and other privileged columns.** A `BEFORE UPDATE` trigger on `profiles` that rejects changes to `role`, `verified_at`, `is_spotlight`, `spotlight_until`, `stripe_*`, `email_verified_at`, `is_minor`, `account_status` unless the caller is `service_role`. Same pattern already proven in `protect_opportunity_columns` (197).
4. **Guard the admin actions** in P0-3 with `isAdmin()`; fix `assertAdmin()` in the CRM to check the role.
5. **Upload route:** allowlist of buckets; path must start with `${user.id}/` (or an org the user belongs to); `upsert` only on own paths; 15 MB body cap; `sharp({ limitInputPixels })`.
6. **Artworks:** trigger making `creator_id` immutable and `current_owner_id` changeable only by the transfer RPC / service role. Tighten `messages_update` to the sender's own `read_at`-style fields.
7. **Revoke `EXECUTE` from `anon, public`** on `get_profiles_by_emails` (and every definer function not meant for anon), then add `set search_path = public` to the 16 definers.
8. **Make private buckets private:** `cvs`, `submissions`, `documents`, `partner-proposals`; serve via short-lived signed URLs.
9. **`parse-opportunity`:** require sign-in, use the durable limiter, block private/loopback/metadata IPs and non-http(s) schemes before fetching.
10. **Upgrade** `next` to 16.5.3 and run `npm audit fix`; re-check the tiptap chain.

---

## 4. Target architecture: defence in depth

No system is unbreakable. The aim is that **any single mistake (a missing check, a leaked key, a phished password) is contained by another layer instead of becoming a breach.** Today one missing line in one place is a breach; after this it should take three independent failures.

```
 Internet ─► Edge (Vercel firewall, bot rules, rate limits, CSP)
          ─► App (one auth module; every action/route declares who may call it; CI enforces it)
          ─► Database (RLS + column privileges + protect triggers = the real boundary)
          ─► Storage (private by default, signed URLs, per-user paths)
 Around all of it: secrets & accounts (MFA, key rotation) · detection (audit log, alerts) · recovery (PITR, runbook)
```

### Layer 1. The database is the boundary

Treat the anon key as public, because it is, and design as if every user has a SQL console limited by RLS.

- **Public data and private data live apart.** `profiles` holds only what a stranger may see; `profile_private` holds the rest (owner-only). Same split anywhere a table mixes the two.
- **Every `UPDATE` policy has a `WITH CHECK`, and every table with privileged columns has a protect trigger.** Users change content; only the server (service role) changes status, money, roles and provenance.
- **Admin is not a column the user can write.** Store it in `auth.users.app_metadata.role` (only the service role can set it), read it in SQL from `auth.jwt() -> 'app_metadata' ->> 'role'`, and in TS from the verified user. One definition, used by both.
- **Functions default to closed.** `alter default privileges in schema public revoke execute on functions from public, anon;` then grant explicitly. Every definer sets `search_path`.
- **An exposure contract, tested.** A script in CI (extend the read-only probe used for this audit) signs in as *anon*, *artist A*, *artist B* and *partner*, and asserts what each can read and write: anon sees no `email` column, B cannot update A's artwork, nobody can set `role`. It runs against a Supabase branch or staging project on every push, so a future migration cannot quietly reopen a hole. It also catches drift from hand-run migrations.

### Layer 2. The app checks every call

- **One module, `src/lib/auth/guards.ts`:** `requireUser()`, `requireAdmin()`, `requireOrgMember(orgId)`, `requireArtworkParty(artworkId)`. They return the caller or throw. No ad-hoc `assertAdmin` copies.
- **CI enforces it.** A checker (the one built for this audit, `guards.js`, made permanent) fails the build if any exported server action or route handler doesn't call a guard or carry an explicit `// public:` reason. Public-by-design actions (claim tokens, subscribe, sign-up confirm) declare it.
- **The service-role key is fenced.** `createAdminClient` is importable only from `server-only` modules, and each use sits *after* a guard. Longer term, replace broad service-role writes with narrow `SECURITY DEFINER` RPCs that check the caller themselves, so the key is used only by crons, webhooks and email.
- **Admins need MFA.** Supabase TOTP; admin guards require `aal2`. A stolen admin password then isn't enough.
- **Input limits everywhere:** body size caps, `zod` schemas on action inputs, pixel limits on images, URL allowlists for server-side fetches.

### Layer 3. The edge

- **Vercel firewall** (on the current plan): managed bot rules, custom rules blocking `/api/*` from known abusive ASNs, and Attack Challenge Mode as a switch for incidents.
- **Durable rate limits** via the existing `rate_limit_hit` RPC on: sign-in, sign-up, password reset, messaging, uploads, every Claude-backed route, every token-redeem route.
- **Content-Security-Policy** with nonces. Ship as `Report-Only` first, collect violations for a week, then enforce. This is the main backstop against XSS stealing sessions.

### Layer 4. Secrets, accounts and supply chain

The NZ and Australian breaches this year mostly began with a phished staff login or a third-party supplier, not a clever exploit. For a small team, this layer is the most likely way in.

- **Hardware-key or app MFA on every console:** GitHub, Vercel, Supabase, Stripe, Resend, Google Workspace, the domain registrar. Remove SMS fallback where possible.
- **Move to Supabase's new API keys** (publishable / secret). Secret keys can be rotated and revoked individually without downtime; then rotate the service-role key on a schedule and after any laptop loss.
- **GitHub:** secret scanning + push protection, Dependabot alerts and weekly updates, and a required CI check on `main` (type-check, guard checker, exposure-contract test, `npm audit --audit-level=high`) even though work lands directly on `main`.
- **Email authentication:** SPF, DKIM and DMARC at `p=reject` for patronage.nz, so scammers can't send "Patronage grant" phishing to artists from your domain. That scam is common in the NZ arts sector.

### Layer 5. Detect and recover

- **Audit log table** (append-only, service-role write): every admin action, role change, payout, provenance transfer, export. Alert (email to you) on any role change and any admin sign-in from a new device.
- **Log drains** from Vercel and Supabase to one place with 90-day retention, so step 1 of a breach review is answerable.
- **Backups you've restored.** Supabase point-in-time recovery, plus a quarterly test restore into a scratch project.
- **A one-page incident runbook:** who to call, how to rotate keys, how to switch on Attack Challenge Mode, the NZ Privacy Commissioner's notification process (as soon as practicable once a notifiable breach is known), and template wording for users.
- **`/.well-known/security.txt`** with a contact address, so a researcher who finds the next hole tells you rather than a forum.

---

## 5. What stays good

- Stripe webhook: raw body, signature verified, dispatch by typed purpose.
- Resend webhook: Svix HMAC with timing-safe compare.
- Cron routes: all check `CRON_SECRET`, fail closed when unset.
- No secrets in git history; `.env*` ignored.
- Sydney region pinning keeps data in-region (useful for privacy obligations too).
- Most partner and studio actions guard correctly through `requireOrg` / `getActingOrg` and RLS.
- Token pages (claim, thanks, Rabobank) validate tokens server-side before acting.
