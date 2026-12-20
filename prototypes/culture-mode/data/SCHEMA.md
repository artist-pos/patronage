# Public art registry and collections: schema design

Status: 2026-12-20. Domain 1 is migration 240 (run, 8,199 works loaded); domains 2 and 3 are migration 241 (run, empty); migration 242 adds the suggestion photo buckets (not yet run). Domain 4 is design only. Pages: `/public-art/[country]/[place]/[work]`, `/public-art/suggest`, `/a/[code]`, review at `/admin/public-art`.

## The principle

**An artwork's identity is separate from any institution's management of it.**

The national registry holds the one public record of each work: what it is, who made it, where it is, where each fact came from. Councils and other organisations connect to that record. They never own it: they keep their own relationship with it, their own condition and maintenance history, and their own private documents. One work can be owned by one organisation, commissioned by a second, sit on land managed by a third and be maintained by a contractor, all without duplicating the public record.

Patronage supplies the record, workflows and coordination. Physical conservation and repair stay with specialist conservators and contractors, and the product copy should say so.

## Five domains

| # | Domain | Holds | Migration |
|---|---|---|---|
| 1 | Public art registry | Works, artists, places, types, sources, media, public history, addresses | 240 (this rewrite) |
| 2 | Institutional collections | Which organisations hold which works and in what role, staff access, accession numbers | 241 |
| 3 | Conservation and maintenance | Condition assessments, maintenance history, tasks, private documents | 241 |
| 4 | Commissioning and acquisition | Opportunities, open calls, selection (already built), plus the link from a commission to the work it produced | 242, small |
| 5 | Public engagement and reporting | Maps, walks, Suggest a work, collection reports | Built on 1–3 |

Each is its own set of tables, joined by IDs. None of them adds columns to `public_artworks` for institutional data.

The lifecycle this supports: a council runs an open call (4) → the selected work is installed and becomes a registry record (1) → it enters the council's collection (2) → inspections and maintenance build up against it for decades (3) → the public page shows its history and restoration milestones (5).

## What it has to handle

- **Any country.** Administrative structures differ in depth and naming (NZ regions and districts; Australian states and councils; US states, counties and cities; French régions, départements and communes). Places have names in several languages.
- **Incomplete records.** Some works are known only to be "somewhere in Westland". The registry must hold them honestly, not invent a point.
- **Scale.** Plan for 1–3 million works and 10 million source links. Postgres handles that with the right indexes, and nothing needs partitioning at that size.
- **Re-imports.** Re-running a source import updates the records it made before, never duplicates them.
- **Permanent addresses.** `/public-art/<country>/<place>/<work>` and `/a/<code>` never break. Renames and merges leave redirects.
- **Private by construction.** Institutional data lives in separate tables, under its own access rules. It never sits as hidden fields on public records.

## Problems with migration 240

| # | Problem | Fix |
|---|---|---|
| 1 | Places hang off the NZ-only `regions`/`cities` (`island in ('north','south')`) | A country-neutral `geo_areas` tree, bridged to `regions`/`cities` where they match |
| 2 | District, locality and suburb are free text on each work | Each is a row in `geo_areas`; a work points at its smallest known area |
| 3 | `name_maori` columns: one extra language, NZ's only | `names jsonb` keyed by language code |
| 4 | Country slug repeated as free text | A `countries` table |
| 5 | `lat`/`lng` doubles, required, with a btree on both | PostGIS point with a GiST index, **optional** when the work is only known to an area |
| 6 | One `year`, from 1000 | `year_start`, `year_end`, `year_circa`; negative years allowed |
| 7 | Types are a fixed check list | Canonical types, with labels per language and country in their own table |
| 8 | Artists are names per work | Artist records, with conservative matching (below) |
| 9 | Sources repeat licence text per row; one `legacy_id` | Source records, linked by the source's own ID |
| 10 | `location_approximate` yes/no | `location_precision`: exact, street, locality, area |
| 11 | `status` is the only state | Status (where the work is) stays; condition (its physical state) moves to assessments in domain 3 |
| 12 | No history | A `public_artwork_events` timeline: installed, relocated, renamed, status and ownership changes, restorations |
| 13 | No media records | `public_artwork_media` with photographer, rights, licence and permission status |
| 14 | No `updated_at` trigger; coverage is a live view | Trigger on update; counts cached on areas and refreshed after imports |
| 15 | Suggestions miss what the new form asks | `submitter_name`, `wants_patron` |
| 16 | No rule for place-slug clashes | The first gets `springfield`; later ones add their parent (`springfield-illinois`); never changed after publishing |

## Domain 1: public art registry (migration 240)

```mermaid
erDiagram
  countries ||--o{ geo_areas : contains
  geo_areas ||--o{ geo_areas : "parent of"
  geo_areas ||--o{ public_artworks : "located in"
  public_art_types ||--o{ public_art_type_labels : "labelled as"
  public_art_types ||--o{ public_artworks : "type of"
  public_artworks ||--o{ public_artwork_artists : credits
  public_art_artists ||--o{ public_artwork_artists : "credited on"
  public_art_artists ||--o{ public_art_artist_matches : "candidate for"
  public_artworks ||--o{ public_artwork_source_links : "found in"
  public_art_sources ||--o{ public_artwork_source_links : provides
  public_artworks ||--o{ public_artwork_media : "pictured in"
  public_artworks ||--o{ public_artwork_events : "history"
  public_artworks ||--o{ public_artwork_redirects : "old addresses"
  public_artworks ||--o{ public_art_suggestions : "edits to"
```

### countries

| Column | Type | Notes |
|---|---|---|
| code | text PK | ISO 3166-1 alpha-2 |
| slug | text unique | `new-zealand`, `australia`: full names in URLs, not codes |
| names | jsonb | `{"en": "New Zealand", "mi": "Aotearoa"}` |
| languages | text[] | Name display order, `{mi,en}` for NZ |
| area_kinds | jsonb | What each depth is called, open-ended: NZ `{"1": "region", "2": "district", "3": "locality", "4": "suburb"}` |
| is_live | boolean | Pages published |

### geo_areas

One tree for every country, **any depth**.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| country_code | text → countries | |
| parent_id | uuid → geo_areas | null at the top level |
| depth | smallint | Set from the parent on insert (parent's depth + 1); no upper limit |
| path | uuid[] | Ancestors, top first; answers "everything in Canterbury" with one indexed query |
| kind | text | `region`, `state`, `district`, `council`, `county`, `city`, `town`, `village`, `hamlet`, `suburb`… |
| slug | text | ASCII, transliterated for non-Latin names |
| names | jsonb | Per language |
| has_page | boolean | An address level. Towns yes; suburbs no (filters on the town page) |
| centre | geography(Point) | |
| bounds | geography(MultiPolygon), nullable | For point-in-area lookups; loaded where licensing allows (OSM, ODbL) |
| osm_id, wikidata | text | Stable outside IDs for re-import matching |
| region_id, city_id | uuid, nullable | Bridges to the NZ tables so artist locations agree |
| work_count, indexable_count | integer | Cached, refreshed after imports and nightly |
| coverage | text | `emerging`, `developing`, `established` |

Unique `(country_code, slug)` where `has_page`. Indexes: GIN on `path`, GiST on `bounds`, btree on `parent_id`.

### public_art_types and public_art_type_labels

The taxonomy and its wording are separate, so the taxonomy can change without touching labels and the reverse.

| public_art_types | Notes |
|---|---|
| slug PK | Canonical and language-neutral: `sculpture`, `mural`, `carved-post`, `gateway` |
| parent_slug | Hierarchy for broad filters (`carved-post` → `carving`) |
| status | `active`, `merged`, `retired`; merged types point at their replacement in `merged_into`, so old records keep resolving |

| public_art_type_labels | Notes |
|---|---|
| type_slug, lang, country_code (nullable) | PK together. `('carved-post', 'en', 'NZ') → "Pou"`, `('carved-post', 'mi', 'NZ') → "Pou"`, `('carved-post', 'en', null) → "Carved post"`, `('gateway', 'en', 'JP') → "Torii"` |
| label, label_plural | |

Lookup order: language and country, then language alone, then English.

### public_artworks

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| short_code | bigint identity unique | `/a/<n>`, global |
| country_code | text → countries | |
| area_id | uuid → geo_areas | Smallest known area: a suburb, a town, or only a district |
| page_area_id | uuid → geo_areas | The area whose page holds the address; fixed at publishing |
| slug | text | Unique within `page_area_id` |
| title, title_lang, title_kind, title_display | | `title_lang` records the source's language |
| type_slug | text → public_art_types | |
| type_raw | text | |
| year_start, year_end, year_circa | | Negative for BCE |
| materials, dimensions | text | |
| status | text | Where the work is: `installed`, `partly-visible`, `in-progress`, `covered`, `relocated`, `removed`, `in-storage`, `destroyed`, `lost`. **Never condition** |
| status_raw, status_recorded | | As before |
| location | geography(Point), **nullable** | GiST index. Generated `lat`/`lng` for the app |
| location_precision | text | `exact`, `street`, `locality`, `area`. A check requires a point unless it's `area` |
| wikidata | text | |
| is_indexable, is_published, hidden_reason | | As before |
| claimed_by, claimed_at | | As before |
| merged_into | uuid, nullable | A folded duplicate keeps its row for redirects and provenance |
| search | tsvector, generated | `simple` + `unaccent`, any language |
| created_at, updated_at | timestamptz | Trigger keeps `updated_at` |

Works with no point appear on their area's page and in lists, never as a map pin.

### public_art_artists, public_artwork_artists, public_art_artist_matches

| public_art_artists | Notes |
|---|---|
| id, slug | |
| name, name_sort, names (jsonb) | |
| kind | `person`, `collective`, `studio`, `unknown` |
| wikidata, ulan | Outside IDs (Wikidata, Getty ULAN) |
| profile_id → profiles, nullable | Set only after verification (below) |

| public_artwork_artists | Notes |
|---|---|
| artwork_id, artist_id, position | |
| role | `artist`, `designer`, `fabricator`, `architect`, `community` |
| name_as_credited | What the source wrote, always kept |

**Matching is conservative.** Two records become one artist automatically only when they share an outside ID. A shared name alone never merges or links anything: it creates a row in `public_art_artist_matches` (`artist_id`, `candidate_artist_id` or `candidate_profile_id`, `reason`, `status: pending | confirmed | rejected`, `reviewed_by`). Admins confirm, or the artist confirms when they claim their works. Until then, same-named credits stay separate artists.

This applies to the NZ load: the five "artist names that would link to a profile" from the dry run become pending matches, not links.

### public_art_sources and public_artwork_source_links

| public_art_sources | Notes |
|---|---|
| id, slug, name | |
| country_code, nullable | null for worldwide sources (OSM, Wikidata) |
| licence, licence_url | |
| use | `full`, `facts`, `contributor` |
| rank | Conflict priority (councils first) |
| last_imported_at | |

| public_artwork_source_links | Notes |
|---|---|
| artwork_id, source_id, external_id | **Unique `(source_id, external_id)`**: re-imports update and never duplicate |
| url, retrieved_at | |
| fields | text[]: which facts came from this source |

### public_artwork_media

Every image is a record with its rights attached, not just a URL on the work.

| Column | Notes |
|---|---|
| id, artwork_id | |
| storage_path or url | Stored object, or a remote URL where the licence allows hotlinking |
| photographer | Credit as it should appear |
| rights_holder | Often the photographer; sometimes a council or agency |
| licence, licence_url | |
| source_id → public_art_sources, nullable | Where it came from |
| permission | `not-needed` (open licence), `pending`, `granted`, `refused`. The NZ Outdoor Art photos start as `pending` |
| permission_note | Who granted it, when, how (email reference) |
| visibility | `public`, `organisation`, `admin`. Only `public` with `granted` or `not-needed` appears on public pages |
| organisation_id, nullable | Set when an organisation uploaded it (for example, an inspection photo) |
| taken_on, caption, alt_text, position | |

### public_artwork_events

The public timeline of a work's life. Domain 3's maintenance records can publish a milestone here; the private detail stays there.

| Column | Notes |
|---|---|
| id, artwork_id | |
| kind | `created`, `installed`, `unveiled`, `relocated`, `renamed`, `status-changed`, `ownership-changed`, `restored`, `damaged`, `removed`, `commissioned` |
| occurred_on, occurred_on_precision | Date, plus `day`, `month`, `year` or `decade` |
| summary | Short public wording ("Restored after earthquake damage") |
| details | jsonb: structured before/after (old and new area, old and new status) |
| visibility | `public` or `admin` |
| source_id or created_by | |

### public_artwork_redirects

`old_path` primary key → `artwork_id`. Area renames add rows too.

### public_art_suggestions

As before, plus `country_code`, `location` (geography), `type_slug`, `submitter_name` (the photo credit) and `wants_patron`.

## Domain 2: institutional collections (migration 241)

### Organisations are partner profiles

Patronage already has organisations: a partner is a `profiles` row with `role = 'partner'`, staff are added through `partner_members` (migration 223), and `is_org_member(org)` decides who can manage it. Collections reuse all of that. Councils, trusts, universities and contractors are partner profiles.

The one gap: in `partner_members` every member is a full owner. A collection needs narrower access for contractors and assessors. Add:

| partner_members (new column) | Notes |
|---|---|
| role | `owner` (default, everyone today), `collection-manager`, `assessor`, `viewer` |

Plus a helper `has_org_role(org, roles text[])`. The organisation's own login stays an owner and can't be removed, as now.

### organisation_artworks

How an organisation relates to a work, over time.

| Column | Notes |
|---|---|
| id | |
| organisation_id → profiles (partner) | |
| artwork_id → public_artworks | |
| role | `owner`, `custodian`, `commissioner`, `maintainer`, `funder`, `landowner`, `lender` |
| starts_on, ends_on | Responsibility changes over a work's life; ended rows stay as history |
| accession_number | The organisation's own catalogue number |
| is_public | Whether the relationship shows on the public page ("Owned by Wellington City Council"). Default true for `owner` and `commissioner`, false otherwise |
| notes | Private |

Unique: one current row per `(organisation_id, artwork_id, role)`, enforced on rows with no `ends_on`. When an ownership row starts or ends with `is_public`, an `ownership-changed` event is added to the public timeline.

An organisation's collection is simply its current `organisation_artworks` rows. No collection table is needed until organisations ask for sub-collections; when they do, add `organisation_collections` and a nullable `collection_id` here.

## Domain 3: conservation and maintenance (migration 241)

Condition is never stored as a field on the work. The current condition is a summary of the latest assessment; the assessments and maintenance records are the history.

### artwork_condition_assessments (append-only)

| Column | Notes |
|---|---|
| id, artwork_id, organisation_id | |
| assessed_on | |
| assessor_name, assessor_profile_id (nullable) | External conservators may not have accounts |
| condition | `excellent`, `good`, `fair`, `poor`, `critical` |
| observations | Text |
| risks | text[]: `structural`, `public-safety`, `vandalism`, `corrosion`, `weathering`, `vegetation`, `water`… |
| recommended_action | Text |
| next_assessment_on | |
| created_by, created_at | Rows are never updated; a correction is a new assessment that references the one it supersedes (`supersedes_id`) |

Photos are `public_artwork_media` rows with `visibility = 'organisation'` and an `assessment_id`.

### artwork_maintenance_events

Work that was done.

| Column | Notes |
|---|---|
| id, artwork_id, organisation_id | |
| kind | `cleaning`, `repair`, `restoration`, `conservation`, `graffiti-removal`, `component-replacement`, `relocation`, `deinstallation`, `other` |
| started_on, completed_on | |
| performed_by | Contractor or conservator name; optionally a partner profile |
| description | |
| cost_amount, cost_currency | Currency per event, for any country |
| task_id, nullable | The task it completed |
| public_summary, nullable | When set, a matching `restored` or `damaged` event goes on the public timeline with only this wording |

Before and after photos are media rows linked by `maintenance_event_id`. Quotes, invoices and reports are documents (below).

### artwork_maintenance_tasks

What needs to happen next.

| Column | Notes |
|---|---|
| id, artwork_id, organisation_id | |
| title, description | |
| priority | `urgent`, `high`, `normal`, `low` |
| due_on | |
| assigned_to_profile_id, assigned_to_name | |
| status | `open`, `scheduled`, `in-progress`, `done`, `cancelled` |
| source_assessment_id, nullable | The assessment that raised it |
| recurrence, nullable | Text such as `every 12 months` for routine inspections or cleaning; completing one creates the next |

### collection_documents

| Column | Notes |
|---|---|
| id, organisation_id | |
| artwork_id, assessment_id, maintenance_event_id, task_id | All nullable: a document attaches where it belongs |
| kind | `quote`, `invoice`, `report`, `contract`, `risk-assessment`, `drawing`, `correspondence`, `other` |
| storage_path | A private storage bucket, under the organisation's folder |
| title, uploaded_by, uploaded_at | |

## Keeping private data private

- **Separate tables.** Everything in domains 2 and 3 lives outside `public_artworks`. The public pages read only domain 1 tables, filtered to `is_published`, `visibility = 'public'` and `is_public`.
- **Row-level security on every institutional table.** Read and write need `has_org_role(organisation_id, …)` or `is_admin()`. Assessors can add assessments and media; viewers read; only owners and collection managers manage tasks, documents and relationships.
- **Private storage.** Collection documents and organisation-only photos go in a private bucket, under `org/<organisation_id>/…`, served by short-lived signed links. The public bucket never holds them.
- **One-way publishing.** Private records reach public pages only by an explicit step that writes new public rows (a public timeline event with its own short summary, a media row switched to public). Nothing is exposed by flipping a frontend flag.
- **Two organisations on one work see only their own records.** Council A never sees Council B's assessments of a shared work.

## Domain 4: commissioning (migration 242)

Opportunities and pipeline applications already exist. The link to the registry is small:

- `public_artworks.commissioned_via` → `opportunities(id)`, nullable.
- `public_artworks.commission_application_id` → `opportunity_applications(id)`, nullable: the selected application.
- When a pipeline commission reaches `production_ready` and is installed, the partner creates the registry record from the application (title, artist, materials pre-filled), with an `organisation_artworks` row (`commissioner`, and `owner` where it applies) and a `commissioned` event.

## Map queries at scale

- **Works in view:** `location && ST_MakeEnvelope(...)` on the GiST index.
- **Zoomed out:** area centres with cached counts, not points (the NZ overview board's design).
- **Later:** vector tiles from PostGIS (`ST_AsMVT`) behind a cache, with no schema change.

## Moving the NZ data across

Nothing is loaded yet, so this is a rewrite of migration 240 and the loader:

1. `countries`: NZ (`mi`, `en`), AU with `is_live = false`.
2. `geo_areas`: 16 regions, 65 districts, 352 towns, 687 suburbs (1,120 areas, depth 4), bridged to `regions`/`cities`. A town that straddles a boundary hangs off its home district; works outside towns sit at district level (27 district pages).
3. `public_art_types` and NZ labels from today's type list (`pou` becomes `carved-post` with NZ labels "Pou").
4. `public_art_sources`: one per dataset in the merged file.
5. Works: each original source record becomes a source link. Works the cleaner flagged as town-centre stand-ins get `location_precision = 'locality'`; any without a usable point get `area`.
6. Artists: credits with the same name are one artist within one district only. The same name in another district is a separate artist with a pending match to the first (750 such matches). The five profile candidates become pending matches.
7. Media: none loaded. NZ Outdoor Art photos can be added later as `permission = pending`, kept off public pages until granted.

## Left out on purpose

- **Description texts and translations.** No description text is stored yet (facts-only sources lend none). Add `public_artwork_texts (artwork_id, lang, body, source_id)` when there is some.
- **Partitioning.** Not needed below tens of millions of rows.
- **Budgets and financial planning.** Costs are recorded per maintenance event. Budget tracking across a collection can be a reporting view later.
- **Sub-collections and loans between organisations.** The `lender` role and the note under `organisation_artworks` leave room for both.
