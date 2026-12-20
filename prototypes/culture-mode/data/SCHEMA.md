# Public art registry: schema design

Status: proposal, 2026-12-20. It replaces migration 240 (written, not yet run), so the tables can still change freely.

## What it has to handle

- **Any country.** New Zealand first, then Australia, then anywhere. Region systems differ: NZ has regions and districts, Australia has states and LGAs, the US has states, counties and cities, Japan has prefectures and municipalities. Countries name places in more than one language: te reo Māori and English in NZ, French and Dutch in Belgium, Japanese and its romanisation.
- **Scale.** OpenStreetMap holds roughly 300,000 public artworks worldwide, and Wikidata and council registers add more. Plan for 1–3 million works and 10 million source links. Postgres handles that easily with the right indexes, and nothing needs partitioning at that size.
- **Re-imports.** Each country is assembled from several sources that publish updates. Re-running an import must update the records it made before, never duplicate them.
- **Permanent addresses.** `/public-art/<country>/<place>/<work>` and `/a/<code>` never break. Renames and merges leave redirects.

## Problems with migration 240

| # | Problem | Why it matters | Fix |
|---|---|---|---|
| 1 | Places link to `regions` and `cities`, which are NZ-only (`island in ('north','south')`, "the 16 NZ regional council areas") | Australia can't be loaded without hacking the artist-location tables | A country-neutral area hierarchy (`geo_areas`), linked to `regions`/`cities` only where they match |
| 2 | `district`, `locality` and `suburb` are free-text columns on every work | Can't be listed, counted or renamed consistently; spelling drifts between sources | Each level is a row in `geo_areas`; a work points at its smallest area |
| 3 | `name_maori` columns | Only one second language, and only NZ's | `names jsonb` keyed by language code (`{"en": "Wellington", "mi": "Te Whanganui-a-Tara"}`) |
| 4 | `country_slug` repeated as free text on places | Typos split a country; no place to keep a country's languages or settings | A `countries` table |
| 5 | `lat`/`lng` doubles with a btree on `(lat, lng)` | Map queries ("works in this view") can't use a btree on two columns well; worldwide this gets slow | A PostGIS `geography(Point)` column with a GiST index |
| 6 | `year between 1000 and 2100`, a single integer | Rules out Roman and other ancient works; can't say "c. 1890" or "1998–2003" | `year_start`, `year_end`, `year_circa`; negative years allowed |
| 7 | `type` is a fixed check list | Every new country brings types (torii, khachkar, stupa, totem pole); a migration each time | A `public_art_types` lookup with labels per language |
| 8 | Artists are names per work | The same artist across 40 works (and countries) has no identity, so no artist page and no reliable link to a Patronage profile | A `public_art_artists` table with the join table carrying role and order |
| 9 | Sources repeat name and licence on every row; `legacy_id` is one text column | 10 million repeated licence strings; a re-import can't match a record by the source's own ID | A `public_art_sources` table (one row per dataset) and a link table with `unique (source_id, external_id)` |
| 10 | `location_approximate` is yes/no | Can't tell "street" from "town centre" from "somewhere in the district" | `location_precision`: exact, street, locality, area |
| 11 | No `updated_at` trigger; coverage is a live view over everything | Stale timestamps; the coverage view gets slow at millions of rows | Trigger on update; coverage and place counts kept on `geo_areas` and refreshed after imports |
| 12 | Suggestions don't store what the new form asks | The R13 Suggest a work form asks for a photo-credit name and an arts patron sign-up | `submitter_name`, `wants_patron` columns |
| 13 | Place slugs are unique per country, with no rule for clashes | The US has 34 Springfields | Rule: the first gets `springfield`, the rest add their state (`springfield-illinois`); slugs never change after publishing |

## The design

```mermaid
erDiagram
  countries ||--o{ geo_areas : contains
  geo_areas ||--o{ geo_areas : "parent of"
  geo_areas ||--o{ public_artworks : "located in"
  public_art_types ||--o{ public_artworks : "type of"
  public_artworks ||--o{ public_artwork_artists : credits
  public_art_artists ||--o{ public_artwork_artists : "credited on"
  public_artworks ||--o{ public_artwork_source_links : "found in"
  public_art_sources ||--o{ public_artwork_source_links : provides
  public_artworks ||--o{ public_artwork_redirects : "old addresses"
  public_artworks ||--o{ public_art_suggestions : "edits to"
```

### countries

One row per country that has public art pages.

| Column | Type | Notes |
|---|---|---|
| code | text PK | ISO 3166-1 alpha-2, `NZ` |
| slug | text unique | `new-zealand`, `australia` (the URL segment; the "Austria vs Australia" decision holds: full names, not codes) |
| names | jsonb | `{"en": "New Zealand", "mi": "Aotearoa"}` |
| languages | text[] | Display order of name languages, `{mi,en}` for NZ |
| area_levels | jsonb | What each level is called here: NZ `{"1": "region", "2": "district", "3": "locality", "4": "suburb"}`, AU `{"1": "state", "2": "council", ...}` |
| is_live | boolean | Pages published for this country |

### geo_areas

The whole place hierarchy in one table, every country alike: country → level 1 (region/state) → level 2 (district/council/county) → level 3 (city/town/village) → level 4 (suburb).

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| country_code | text → countries | |
| parent_id | uuid → geo_areas | null for level 1 |
| level | smallint 1–4 | |
| kind | text | `region`, `state`, `district`, `council`, `city`, `town`, `village`, `hamlet`, `suburb` |
| slug | text | ASCII, transliterated for non-Latin names |
| names | jsonb | Per language |
| has_page | boolean | Whether it's an address level (`/public-art/<country>/<slug>`). Towns yes; suburbs no, they're filters on the town page |
| centre | geography(Point) | Label and zoom point |
| bounds | geography(MultiPolygon), nullable | For "which area is this point in"; loaded where licensing allows (OSM boundaries, ODbL) |
| osm_id, wikidata | text | Stable outside identifiers, so a re-import matches areas |
| region_id, city_id | uuid, nullable | Bridges to the existing NZ `regions`/`cities` tables, so artist locations and public art agree |
| work_count, indexable_count | integer | Cached; refreshed after each import and by a nightly job |
| coverage | text | `emerging`, `developing`, `established`, from the coverage rules |

Unique: `(country_code, slug)` among rows with a page. Index: GiST on `bounds`, btree on `parent_id`.

### public_art_types

| Column | Type | Notes |
|---|---|---|
| slug | text PK | `sculpture`, `mural`, `pou`, `torii` |
| names | jsonb | Per language |
| parent_slug | text, nullable | Groups local types under broad ones for filters (`pou` → `carving`) |
| countries | text[], nullable | Only offered in these countries; null means everywhere |

### public_artworks

The record. Mostly as before; the changes are marked.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| short_code | bigint identity unique | `/a/<n>`, global across countries |
| country_code | text → countries | |
| area_id | uuid → geo_areas | **New.** The smallest area the work sits in (suburb or town). Region and district come from walking up; no free-text copies |
| page_area_id | uuid → geo_areas | **New.** The area whose page holds the work's address (the town, or the district for works outside towns). Fixed at publishing so addresses never move |
| slug | text | Unique within `page_area_id` |
| title, title_lang | text | **New `title_lang`.** The title in the language the source gave it |
| title_kind, title_display | | As before |
| type_slug | text → public_art_types | **Replaces the fixed check list** |
| type_raw | text | |
| year_start, year_end | integer, nullable | **Replaces `year`.** Negative for BCE; equal when one year |
| year_circa | boolean | "c. 1890" |
| materials, dimensions | text | |
| status, status_raw, status_recorded | | As before |
| location | geography(Point) not null | **Replaces `lat`/`lng`.** GiST index. Generated `lat`/`lng` columns kept for the app |
| location_precision | text | **Replaces `location_approximate`:** `exact`, `street`, `locality`, `area` |
| wikidata | text | |
| is_indexable, is_published, hidden_reason | | As before |
| claimed_by, claimed_at | | As before |
| merged_into | uuid, nullable | **New.** Set on a duplicate folded into another record; the duplicate stays for its redirect and provenance (replaces `merged_from[]`) |
| search | tsvector, generated | **New.** Title, artist names and materials, `simple` config with `unaccent` so it works in any language |
| created_at, updated_at | timestamptz | `updated_at` set by trigger |

Indexes: GiST `location`; `(page_area_id, slug)` unique; `(area_id)`; `(country_code, type_slug)`; partial `(country_code) where is_indexable`; GIN `search`; trigram on `title`.

### public_art_artists and public_artwork_artists

| public_art_artists | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name, name_sort | text | `name_sort` is "Ashken, Tanya" |
| names | jsonb | Other spellings and scripts |
| kind | text | `person`, `collective`, `studio`, `unknown` |
| profile_id | uuid → profiles, nullable | Set when they're on Patronage. A link, never a requirement |
| wikidata, ulan | text | Outside identifiers (Getty ULAN for artists) for matching across sources and countries |
| slug | text unique | For an artist's public art page later |

| public_artwork_artists | Type | Notes |
|---|---|---|
| artwork_id, artist_id | uuid | PK together |
| position | smallint | Order as credited |
| role | text | `artist`, `designer`, `fabricator`, `architect`, `community` |
| name_as_credited | text | What the source wrote, kept even after matching to an artist |

Artist matching stays conservative: link to an existing artist only on a shared outside ID, or an exact name match within the same country. Otherwise make a new artist; merging later is cheap.

### public_art_sources and public_artwork_source_links

| public_art_sources | Type | Notes |
|---|---|---|
| id | uuid PK | |
| slug | text unique | `ccc-public-art`, `osm`, `wikidata`, `community` |
| name | text | "Christchurch City Council" |
| country_code | text, nullable | null for worldwide sources like OSM |
| licence, licence_url | text | |
| use | text | `full` (text and images), `facts` (facts only), `contributor` |
| rank | smallint | Which source wins a conflict (councils first, as now) |
| last_imported_at | timestamptz | |

| public_artwork_source_links | Type | Notes |
|---|---|---|
| artwork_id, source_id | uuid | |
| external_id | text | The source's own ID: `node/123456`, `Q4783`, `art-123`. **Unique with `source_id`**, so re-imports update and never duplicate |
| url | text | |
| retrieved_at | date | |
| fields | text[] | Which facts came from here (`{title,year,location}`), for attribution and conflict checks |

### public_artwork_redirects

As before: `old_path` primary key → `artwork_id`. Area renames add rows too.

### public_art_suggestions

As before, plus:

| Column | Notes |
|---|---|
| country_code | Where the suggestion is |
| location | geography(Point), replacing `lat`/`lng` |
| submitter_name | The photo credit when they took the photo |
| wants_patron | They ticked "Sign me up as an arts patron" |
| type_slug | Replaces free-text `type` |

## Map queries at scale

- **"Works in this view":** `where location && ST_MakeEnvelope(...)` on the GiST index, limited and ordered by indexability. Fast at millions of rows.
- **Zoomed out (a country or the world):** don't send points. Send `geo_areas` centres with their cached `work_count`. That is the NZ overview board's design already.
- **Later, if the map gets heavy:** vector tiles straight from PostGIS (`ST_AsMVT`) behind a cache. No schema change needed.

## Moving the NZ data across

Nothing is loaded yet, so this is a rewrite of migration 240 and the loader, not a data migration:

1. `countries`: NZ row (languages `mi`, `en`), AU row with `is_live = false`.
2. `geo_areas`: the 17 regions, 66 districts and the localities from the OSM place data already fetched, linked to `regions`/`cities` where they match. The 379 places become areas with `has_page = true`.
3. `public_art_sources`: one row per dataset in the merged file (about 15).
4. Works: `legacy_id` becomes a source link (`source = merged dataset`, `external_id = art-123`), alongside one link per original source record.
5. Artists: names grouped into artists by exact match within NZ; the five profile matches carry over.

## Left out on purpose

- **Translations of descriptions.** No description text is stored yet (facts-only sources lend none). Add a `public_artwork_texts (artwork_id, lang, body, source_id)` table when there are descriptions to show.
- **Partitioning by country.** Not needed below tens of millions of rows; the country column and indexes are enough.
- **Per-field version history.** Source links record where facts came from; full edit history can come with the admin editor.
