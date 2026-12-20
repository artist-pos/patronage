-- 240 — Public art registry (domain 1 of prototypes/culture-mode/data/SCHEMA.md)
--
-- The national record of public artworks behind /public-art, for any country: countries, a place tree of
-- any depth, works, artists, sources, media, a public timeline, redirects and public suggestions.
-- Institutional collections, condition and maintenance are NOT here (migration 241): an artwork's identity
-- is separate from any organisation's management of it, and private data never sits on these tables.
--
-- Addresses are permanent: /public-art/<country slug>/<area slug>/<work slug>, plus /a/<short_code> for
-- plaques. Never change a published slug or page area; add a redirect instead.
--
-- Run manually in the Supabase SQL Editor. Needs Postgres 15+ (unique nulls not distinct). Enables PostGIS
-- and unaccent in the extensions schema (pg_trgm is already on, from 195); names are left unqualified so they
-- resolve wherever an extension already lives, through the editor's search path (public, extensions).
-- The data load is a separate step: prototypes/culture-mode/tools/load-public-art.mjs.

create extension if not exists postgis with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent() is only STABLE, so generated columns and indexes need an IMMUTABLE wrapper.
create or replace function public.pa_unaccent(text)
returns text
language sql
immutable
parallel safe
strict
set search_path = public, extensions
as $$ select unaccent('unaccent'::regdictionary, $1) $$;

create or replace function public.pa_touch_updated_at()
returns trigger
language plpgsql
as $$ begin new.updated_at := now(); return new; end $$;

-- ── Countries ───────────────────────────────────────────────────────────────
create table if not exists public.countries (
  code        text primary key check (code ~ '^[A-Z]{2}$'),            -- ISO 3166-1 alpha-2
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),  -- full name in URLs, never the code
  names       jsonb not null check (jsonb_typeof(names) = 'object'),    -- {"en": "New Zealand", "mi": "Aotearoa"}
  languages   text[] not null default '{en}',                           -- name display order
  area_kinds  jsonb not null default '{}',                              -- what each depth is called here: {"1": "region", ...}
  is_live     boolean not null default false,                           -- public art pages published
  created_at  timestamptz not null default now()
);
comment on table public.countries is 'Countries with public art pages. Public read; written by migration and admin.';

insert into public.countries (code, slug, names, languages, area_kinds, is_live) values
  ('NZ', 'new-zealand', '{"en": "New Zealand", "mi": "Aotearoa"}', '{mi,en}',
   '{"1": "region", "2": "district", "3": "locality", "4": "suburb"}', false),
  ('AU', 'australia', '{"en": "Australia"}', '{en}',
   '{"1": "state", "2": "council", "3": "locality", "4": "suburb"}', false)
on conflict (code) do nothing;

-- ── Place tree ──────────────────────────────────────────────────────────────
-- One tree for every country, any depth: region/state → district/council/county → town → suburb → ...
-- A work points at the smallest area it is known to be in.
create table if not exists public.geo_areas (
  id               uuid primary key default gen_random_uuid(),
  country_code     text not null references public.countries(code),
  parent_id        uuid references public.geo_areas(id) on delete restrict,
  depth            smallint not null default 1,          -- set by trigger from the parent
  path             uuid[] not null default '{}',         -- ancestors, top first; set by trigger
  kind             text not null check (kind ~ '^[a-z]+(-[a-z]+)*$'),  -- region, state, district, council, city, town, village, hamlet, suburb...
  slug             text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  names            jsonb not null check (jsonb_typeof(names) = 'object' and names ? 'en'),
  has_page         boolean not null default false,       -- an address level: /public-art/<country>/<slug>
  lat              double precision check (lat between -90 and 90),
  lng              double precision check (lng between -180 and 180),
  centre           geography(Point, 4326) generated always as (
                     case when lat is null or lng is null then null
                          else st_setsrid(st_makepoint(lng, lat), 4326)::geography end
                   ) stored,
  bounds           geography(MultiPolygon, 4326),  -- loaded where licensing allows
  osm_id           text,
  wikidata         text check (wikidata is null or wikidata ~ '^Q[0-9]+$'),
  region_id        uuid references public.regions(id) on delete set null,  -- bridges to the NZ location tables
  city_id          uuid references public.cities(id) on delete set null,
  work_count       integer not null default 0,           -- cached by refresh_public_art_counts()
  indexable_count  integer not null default 0,
  coverage         text check (coverage is null or coverage in ('emerging', 'developing', 'established')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint geo_areas_parent_slug_key unique nulls not distinct (country_code, parent_id, slug),
  check (parent_id is null or parent_id <> id)
);
create unique index if not exists geo_areas_page_slug_key on public.geo_areas (country_code, slug) where has_page;
create index if not exists geo_areas_parent_idx on public.geo_areas (parent_id);
create index if not exists geo_areas_path_idx on public.geo_areas using gin (path);
create index if not exists geo_areas_centre_idx on public.geo_areas using gist (centre);
create index if not exists geo_areas_bounds_idx on public.geo_areas using gist (bounds);
create unique index if not exists geo_areas_osm_key on public.geo_areas (osm_id) where osm_id is not null;
comment on table public.geo_areas is
  'Place tree for public art, any country and depth. Public read; written by import and admin. Moving an area to a new parent does not re-path its children: re-run the import or re-path them in the same transaction.';

create or replace function public.geo_areas_set_path()
returns trigger
language plpgsql
as $$
declare p record;
begin
  if new.parent_id is null then
    new.depth := 1;
    new.path := '{}';
  else
    select depth, path, country_code into p from public.geo_areas where id = new.parent_id;
    if not found then raise exception 'geo_areas: parent % not found', new.parent_id; end if;
    if p.country_code <> new.country_code then raise exception 'geo_areas: parent is in another country'; end if;
    if new.id = any(p.path) then raise exception 'geo_areas: an area cannot sit inside itself'; end if;
    new.depth := p.depth + 1;
    new.path := p.path || new.parent_id;
  end if;
  return new;
end $$;

drop trigger if exists geo_areas_set_path on public.geo_areas;
create trigger geo_areas_set_path before insert or update of parent_id on public.geo_areas
  for each row execute function public.geo_areas_set_path();
drop trigger if exists geo_areas_touch on public.geo_areas;
create trigger geo_areas_touch before update on public.geo_areas
  for each row execute function public.pa_touch_updated_at();

-- ── Types ───────────────────────────────────────────────────────────────────
-- The taxonomy is language-neutral; its wording lives in public_art_type_labels, per language and country.
create table if not exists public.public_art_types (
  slug         text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  parent_slug  text references public.public_art_types(slug) on update cascade,
  status       text not null default 'active' check (status in ('active', 'merged', 'retired')),
  merged_into  text references public.public_art_types(slug) on update cascade,
  sort_order   integer not null default 100,
  check (status <> 'merged' or merged_into is not null)
);

create table if not exists public.public_art_type_labels (
  id            uuid primary key default gen_random_uuid(),
  type_slug     text not null references public.public_art_types(slug) on update cascade on delete cascade,
  lang          text not null check (lang ~ '^[a-z]{2,3}$'),
  country_code  text references public.countries(code),   -- null = every country
  label         text not null,
  label_plural  text not null,
  constraint public_art_type_labels_key unique nulls not distinct (type_slug, lang, country_code)
);
comment on table public.public_art_type_labels is
  'Type wording. Look up (lang, country), then (lang, null), then (en, null).';

insert into public.public_art_types (slug, parent_slug, sort_order) values
  ('sculpture', null, 10), ('carving', null, 15), ('mural', null, 20), ('statue', 'sculpture', 30),
  ('memorial', null, 40), ('carved-post', 'carving', 50), ('mosaic', null, 60), ('fountain', null, 70),
  ('window', null, 80), ('painted-box', null, 90), ('other', null, 999)
on conflict (slug) do nothing;

insert into public.public_art_type_labels (type_slug, lang, country_code, label, label_plural) values
  ('sculpture', 'en', null, 'Sculpture', 'Sculptures'),
  ('carving', 'en', null, 'Carving', 'Carvings'),
  ('mural', 'en', null, 'Mural', 'Murals'),
  ('statue', 'en', null, 'Statue', 'Statues'),
  ('memorial', 'en', null, 'Memorial', 'Memorials'),
  ('carved-post', 'en', null, 'Carved post', 'Carved posts'),
  ('carved-post', 'en', 'NZ', 'Pou', 'Pou'),
  ('carved-post', 'mi', 'NZ', 'Pou', 'Pou'),
  ('mosaic', 'en', null, 'Mosaic', 'Mosaics'),
  ('fountain', 'en', null, 'Fountain', 'Fountains'),
  ('window', 'en', null, 'Window', 'Windows'),
  ('painted-box', 'en', null, 'Painted utility box', 'Painted utility boxes'),
  ('painted-box', 'en', 'NZ', 'Painted box', 'Painted boxes'),
  ('other', 'en', null, 'Other', 'Other works')
on conflict on constraint public_art_type_labels_key do nothing;

-- ── Sources ─────────────────────────────────────────────────────────────────
-- One row per dataset. 'facts' sources lend no text or images.
create table if not exists public.public_art_sources (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null,
  country_code      text references public.countries(code),   -- null for worldwide sources (OSM, Wikidata)
  url               text check (url is null or url ~ '^https?://'),
  licence           text not null,
  licence_url       text check (licence_url is null or licence_url ~ '^https?://'),
  use               text not null check (use in ('full', 'facts', 'contributor', 'internal')),
  rank              smallint not null default 50,             -- lower wins a conflict (councils first)
  last_imported_at  timestamptz,
  created_at        timestamptz not null default now()
);
comment on table public.public_art_sources is 'Datasets public art records come from, with their licence. Public read.';

-- ── Works ───────────────────────────────────────────────────────────────────
create table if not exists public.public_artworks (
  id                  uuid primary key default gen_random_uuid(),
  short_code          bigint generated always as identity unique,   -- /a/<short_code>, global
  country_code        text not null references public.countries(code),
  area_id             uuid not null references public.geo_areas(id) on delete restrict,  -- smallest known area
  page_area_id        uuid not null references public.geo_areas(id) on delete restrict,  -- holds the address; fixed once published
  slug                text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title               text,                       -- as the source wrote it; null when untitled
  title_lang          text check (title_lang is null or title_lang ~ '^[a-z]{2,3}$'),
  -- 'given' = a real title; 'place' = a street or place name standing in for one; 'none' = untitled.
  title_kind          text not null default 'given' check (title_kind in ('given', 'place', 'none')),
  title_display       text not null,              -- what pages show
  type_slug           text not null default 'other' references public.public_art_types(slug) on update cascade,
  type_raw            text,
  year_start          integer check (year_start is null or year_start between -5000 and 2100),  -- negative = BCE
  year_end            integer check (year_end is null or year_end between -5000 and 2100),
  year_circa          boolean not null default false,
  materials           text,
  dimensions          text,
  -- Where the work is. Never its physical condition: that comes from assessments (migration 241).
  status              text not null default 'installed' check (status in (
                        'installed', 'partly-visible', 'in-progress', 'covered', 'relocated',
                        'removed', 'in-storage', 'destroyed', 'lost', 'private')),
  status_raw          text,
  -- Most sources record no status, so 'installed' often means "not known to be gone". When false,
  -- pages say "last recorded" rather than promise the work is there.
  status_recorded     boolean not null default false,
  lat                 double precision check (lat between -90 and 90),
  lng                 double precision check (lng between -180 and 180),
  location            geography(Point, 4326) generated always as (
                        case when lat is null or lng is null then null
                             else st_setsrid(st_makepoint(lng, lat), 4326)::geography end
                      ) stored,
  -- exact: the work's spot. street: a point on the right street. locality: a town-centre stand-in.
  -- area: no usable point; the work is only known to be in area_id, and is never drawn as a map pin.
  location_precision  text not null default 'exact' check (location_precision in ('exact', 'street', 'locality', 'area')),
  wikidata            text check (wikidata is null or wikidata ~ '^Q[0-9]+$'),
  -- Indexed in search only with a title, a named artist and two of year, materials, size, place.
  is_indexable        boolean not null default false,
  is_published        boolean not null default true,
  hidden_reason       text check (hidden_reason is null or hidden_reason in ('not-artwork', 'indoor', 'duplicate', 'licence', 'review')),
  merged_into         uuid references public.public_artworks(id) on delete set null,  -- a folded duplicate keeps its row
  -- An artist's claim adds to the record; it never decides whether the record exists.
  claimed_by          uuid references public.profiles(id) on delete set null,
  claimed_at          timestamptz,
  search              tsvector generated always as (
                        to_tsvector('simple'::regconfig, public.pa_unaccent(
                          coalesce(title, '') || ' ' || title_display || ' ' || coalesce(materials, '')))
                      ) stored,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (page_area_id, slug),
  check ((lat is null) = (lng is null)),
  check (lat is not null or location_precision = 'area'),
  check (year_end is null or year_start is null or year_end >= year_start),
  check (merged_into is null or merged_into <> id)
);
create index if not exists public_artworks_area_idx on public.public_artworks (area_id);
create index if not exists public_artworks_location_idx on public.public_artworks using gist (location);
create index if not exists public_artworks_country_type_idx on public.public_artworks (country_code, type_slug);
create index if not exists public_artworks_indexable_idx on public.public_artworks (country_code) where is_indexable and is_published;
create index if not exists public_artworks_search_idx on public.public_artworks using gin (search);
create index if not exists public_artworks_title_trgm_idx on public.public_artworks using gin (title gin_trgm_ops);
create index if not exists public_artworks_merged_idx on public.public_artworks (merged_into) where merged_into is not null;
create index if not exists public_artworks_claimed_idx on public.public_artworks (claimed_by) where claimed_by is not null;
comment on table public.public_artworks is
  'One public artwork: the canonical public record. Public read when published. No institutional or condition data here (see migration 241).';

drop trigger if exists public_artworks_touch on public.public_artworks;
create trigger public_artworks_touch before update on public.public_artworks
  for each row execute function public.pa_touch_updated_at();

-- Addresses that used to point at a work (a renamed slug, a merged duplicate, a renamed area).
create table if not exists public.public_artwork_redirects (
  old_path    text primary key check (old_path ~ '^/'),
  artwork_id  uuid not null references public.public_artworks(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists public_artwork_redirects_artwork_idx on public.public_artwork_redirects (artwork_id);

-- ── Artists ─────────────────────────────────────────────────────────────────
-- One identity across works and countries. A shared name alone never merges artists or links a profile:
-- it creates a pending row in public_art_artist_matches for an admin (or the artist) to confirm.
create table if not exists public.public_art_artists (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  name_sort   text not null,                  -- "Ashken, Tanya"
  names       jsonb not null default '{}',    -- other spellings and scripts
  kind        text not null default 'person' check (kind in ('person', 'collective', 'studio', 'unknown')),
  wikidata    text unique check (wikidata is null or wikidata ~ '^Q[0-9]+$'),
  ulan        text unique check (ulan is null or ulan ~ '^[0-9]+$'),   -- Getty ULAN
  profile_id  uuid references public.profiles(id) on delete set null,  -- set only after a confirmed match
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists public_art_artists_name_trgm_idx on public.public_art_artists using gin ((public.pa_unaccent(lower(name))) gin_trgm_ops);
create index if not exists public_art_artists_profile_idx on public.public_art_artists (profile_id) where profile_id is not null;
drop trigger if exists public_art_artists_touch on public.public_art_artists;
create trigger public_art_artists_touch before update on public.public_art_artists
  for each row execute function public.pa_touch_updated_at();

create table if not exists public.public_artwork_artists (
  artwork_id        uuid not null references public.public_artworks(id) on delete cascade,
  artist_id         uuid not null references public.public_art_artists(id) on delete restrict,
  position          smallint not null default 0,
  role              text not null default 'artist' check (role in ('artist', 'designer', 'fabricator', 'architect', 'community')),
  name_as_credited  text not null,            -- what the source wrote, kept after matching
  primary key (artwork_id, artist_id, role)
);
create index if not exists public_artwork_artists_artist_idx on public.public_artwork_artists (artist_id);

create table if not exists public.public_art_artist_matches (
  id                    uuid primary key default gen_random_uuid(),
  artist_id             uuid not null references public.public_art_artists(id) on delete cascade,
  candidate_artist_id   uuid references public.public_art_artists(id) on delete cascade,  -- may be the same person
  candidate_profile_id  uuid references public.profiles(id) on delete cascade,            -- may be their Patronage profile
  reason                text not null,        -- 'same name, another region', 'same name as profile'
  status                text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  reviewed_by           uuid references public.profiles(id) on delete set null,
  reviewed_at           timestamptz,
  created_at            timestamptz not null default now(),
  check ((candidate_artist_id is null) <> (candidate_profile_id is null)),
  check (candidate_artist_id is null or candidate_artist_id <> artist_id),
  constraint public_art_artist_matches_key unique nulls not distinct (artist_id, candidate_artist_id, candidate_profile_id)
);
create index if not exists public_art_artist_matches_pending_idx on public.public_art_artist_matches (created_at) where status = 'pending';

-- ── Provenance ──────────────────────────────────────────────────────────────
-- Where each work was found. external_id is the source's own ID, so a re-import updates and never duplicates.
create table if not exists public.public_artwork_source_links (
  id            uuid primary key default gen_random_uuid(),
  artwork_id    uuid not null references public.public_artworks(id) on delete cascade,
  source_id     uuid not null references public.public_art_sources(id) on delete restrict,
  external_id   text not null,                -- 'node/4730332948', 'Q83851858', 'PublicPlaceArtID 310268', 'art-55'
  url           text check (url is null or url ~ '^https?://'),
  retrieved_at  date,
  fields        text[] not null default '{}', -- which facts came from here
  created_at    timestamptz not null default now(),
  unique (source_id, external_id)
);
create index if not exists public_artwork_source_links_artwork_idx on public.public_artwork_source_links (artwork_id);

-- ── Media ───────────────────────────────────────────────────────────────────
-- Every image carries its rights. Public pages show only public images with permission granted or not needed.
create table if not exists public.public_artwork_media (
  id               uuid primary key default gen_random_uuid(),
  artwork_id       uuid not null references public.public_artworks(id) on delete cascade,
  storage_path     text,                      -- our storage
  url              text check (url is null or url ~ '^https?://'),  -- remote, where the licence allows
  photographer     text,                      -- credit as it should appear
  rights_holder    text,
  licence          text,
  licence_url      text check (licence_url is null or licence_url ~ '^https?://'),
  source_id        uuid references public.public_art_sources(id) on delete set null,
  permission       text not null default 'pending' check (permission in ('not-needed', 'pending', 'granted', 'refused')),
  permission_note  text,                      -- who granted it, when, how
  visibility       text not null default 'public' check (visibility in ('public', 'organisation', 'admin')),
  organisation_id  uuid references public.profiles(id) on delete set null,  -- set when an organisation uploaded it
  uploaded_by      uuid references public.profiles(id) on delete set null,
  taken_on         date,
  caption          text,
  alt_text         text,
  position         smallint not null default 0,
  created_at       timestamptz not null default now(),
  check ((storage_path is null) <> (url is null)),
  check (visibility <> 'organisation' or organisation_id is not null)
);
create index if not exists public_artwork_media_artwork_idx on public.public_artwork_media (artwork_id, position);
create index if not exists public_artwork_media_pending_idx on public.public_artwork_media (created_at) where permission = 'pending';

-- ── Public timeline ─────────────────────────────────────────────────────────
-- Milestones in a work's life. Private maintenance detail stays in migration 241's tables; publishing a
-- milestone writes a new row here with its own short public wording.
create table if not exists public.public_artwork_events (
  id                      uuid primary key default gen_random_uuid(),
  artwork_id              uuid not null references public.public_artworks(id) on delete cascade,
  kind                    text not null check (kind in (
                            'created', 'commissioned', 'installed', 'unveiled', 'relocated', 'renamed',
                            'status-changed', 'ownership-changed', 'restored', 'damaged', 'removed')),
  occurred_on             date,
  occurred_on_precision   text not null default 'day' check (occurred_on_precision in ('day', 'month', 'year', 'decade')),
  summary                 text not null check (char_length(summary) <= 300),
  details                 jsonb not null default '{}',   -- structured before/after
  visibility              text not null default 'public' check (visibility in ('public', 'admin')),
  source_id               uuid references public.public_art_sources(id) on delete set null,
  created_by              uuid references public.profiles(id) on delete set null,
  created_at              timestamptz not null default now()
);
create index if not exists public_artwork_events_artwork_idx on public.public_artwork_events (artwork_id, occurred_on);

-- ── Suggestions ("Suggest a work") ──────────────────────────────────────────
-- Written only by the server action (service role, spam guards there); read and reviewed by admins.
create table if not exists public.public_art_suggestions (
  id                    uuid primary key default gen_random_uuid(),
  kind                  text not null check (kind in ('new', 'correction', 'information', 'own-work')),
  artwork_id            uuid references public.public_artworks(id) on delete set null,
  country_code          text references public.countries(code),
  title                 text check (title is null or char_length(title) <= 200),
  artist                text check (artist is null or char_length(artist) <= 200),
  type_slug             text references public.public_art_types(slug) on update cascade,
  year                  integer check (year is null or year between -5000 and 2100),
  materials             text check (materials is null or char_length(materials) <= 300),
  lat                   double precision check (lat between -90 and 90),
  lng                   double precision check (lng between -180 and 180),
  location              geography(Point, 4326) generated always as (
                          case when lat is null or lng is null then null
                               else st_setsrid(st_makepoint(lng, lat), 4326)::geography end
                        ) stored,
  address               text check (address is null or char_length(address) <= 300),
  details               text check (details is null or char_length(details) <= 2000),
  source_url            text check (source_url is null or (source_url ~ '^https?://' and char_length(source_url) <= 500)),
  photo_path            text,                 -- private storage until reviewed
  photo_licence_given   boolean not null default false,  -- they took it and license Patronage to show it
  submitter_name        text check (submitter_name is null or char_length(submitter_name) <= 120),  -- the photo credit
  submitter_email       text check (submitter_email is null or char_length(submitter_email) <= 254),
  submitter_profile_id  uuid references public.profiles(id) on delete set null,
  wants_patron          boolean not null default false,  -- ticked "Sign me up as an arts patron"
  status                text not null default 'new' check (status in ('new', 'accepted', 'dismissed', 'duplicate')),
  reviewed_by           uuid references public.profiles(id) on delete set null,
  reviewed_at           timestamptz,
  created_at            timestamptz not null default now(),
  check (kind in ('new', 'own-work') or artwork_id is not null),
  check (not photo_licence_given or submitter_name is not null)
);
create index if not exists public_art_suggestions_status_idx on public.public_art_suggestions (status, created_at desc);

-- ── Cached counts ───────────────────────────────────────────────────────────
-- Each area counts its own works and every work in the areas below it. Run after imports and nightly.
create or replace function public.refresh_public_art_counts()
returns void
language sql
security definer
set search_path = public
as $$
  with hits as (
    select unnest(a.path || a.id) as area_id, w.is_indexable
    from public.public_artworks w
    join public.geo_areas a on a.id = w.area_id
    where w.is_published and w.merged_into is null
  ),
  agg as (
    select area_id, count(*)::int as n, (count(*) filter (where is_indexable))::int as i
    from hits group by area_id
  )
  update public.geo_areas g
  set work_count = coalesce(agg.n, 0), indexable_count = coalesce(agg.i, 0)
  from public.geo_areas g2
  left join agg on agg.area_id = g2.id
  where g.id = g2.id
    and (g.work_count is distinct from coalesce(agg.n, 0) or g.indexable_count is distinct from coalesce(agg.i, 0));
$$;
revoke all on function public.refresh_public_art_counts() from public, anon, authenticated;
grant execute on function public.refresh_public_art_counts() to service_role;

-- ── Coverage per page area (internal) ───────────────────────────────────────
-- How complete each address area's records are, to rate coverage and direct research. Reads through the
-- caller's RLS, so the public sees counts over published works only. Not shown on public pages.
create or replace view public.public_art_area_coverage
with (security_invoker = true) as
select
  w.country_code,
  w.page_area_id,
  a.slug                                                       as area_slug,
  a.names ->> 'en'                                             as area_name,
  count(*)                                                     as works,
  count(*) filter (where w.status = 'installed')               as installed,
  count(*) filter (where w.title_kind = 'given')               as titled,
  count(*) filter (where exists (select 1 from public.public_artwork_artists x where x.artwork_id = w.id)) as attributed,
  count(*) filter (where w.year_start is not null)             as dated,
  count(*) filter (where w.location_precision in ('exact', 'street')) as precisely_located,
  count(*) filter (where w.status_recorded)                    as status_recorded,
  count(*) filter (where w.is_indexable)                       as indexable,
  count(*) filter (where w.claimed_by is not null)             as claimed
from public.public_artworks w
join public.geo_areas a on a.id = w.page_area_id
where w.merged_into is null
group by w.country_code, w.page_area_id, a.slug, a.names;

-- ── Row level security ──────────────────────────────────────────────────────
-- Writes go through the import (service role) and server actions, so there are no client write policies.
alter table public.countries                    enable row level security;
alter table public.geo_areas                    enable row level security;
alter table public.public_art_types             enable row level security;
alter table public.public_art_type_labels       enable row level security;
alter table public.public_art_sources           enable row level security;
alter table public.public_artworks              enable row level security;
alter table public.public_artwork_redirects     enable row level security;
alter table public.public_art_artists           enable row level security;
alter table public.public_artwork_artists       enable row level security;
alter table public.public_art_artist_matches    enable row level security;
alter table public.public_artwork_source_links  enable row level security;
alter table public.public_artwork_media         enable row level security;
alter table public.public_artwork_events        enable row level security;
alter table public.public_art_suggestions       enable row level security;

drop policy if exists "countries are publicly readable" on public.countries;
create policy "countries are publicly readable" on public.countries for select using (true);

drop policy if exists "geo areas are publicly readable" on public.geo_areas;
create policy "geo areas are publicly readable" on public.geo_areas for select using (true);

drop policy if exists "public art types are publicly readable" on public.public_art_types;
create policy "public art types are publicly readable" on public.public_art_types for select using (true);

drop policy if exists "public art type labels are publicly readable" on public.public_art_type_labels;
create policy "public art type labels are publicly readable" on public.public_art_type_labels for select using (true);

drop policy if exists "public art sources are publicly readable" on public.public_art_sources;
create policy "public art sources are publicly readable" on public.public_art_sources for select using (true);

drop policy if exists "published public artworks are publicly readable" on public.public_artworks;
create policy "published public artworks are publicly readable" on public.public_artworks
  for select using (is_published or public.is_admin());

drop policy if exists "public artwork redirects are publicly readable" on public.public_artwork_redirects;
create policy "public artwork redirects are publicly readable" on public.public_artwork_redirects for select using (true);

drop policy if exists "public art artists are publicly readable" on public.public_art_artists;
create policy "public art artists are publicly readable" on public.public_art_artists for select using (true);

drop policy if exists "public artwork artists are publicly readable" on public.public_artwork_artists;
create policy "public artwork artists are publicly readable" on public.public_artwork_artists for select using (true);

drop policy if exists "admins read artist matches" on public.public_art_artist_matches;
create policy "admins read artist matches" on public.public_art_artist_matches for select using (public.is_admin());

drop policy if exists "public artwork source links are publicly readable" on public.public_artwork_source_links;
create policy "public artwork source links are publicly readable" on public.public_artwork_source_links for select using (true);

drop policy if exists "public artwork media by visibility" on public.public_artwork_media;
create policy "public artwork media by visibility" on public.public_artwork_media for select using (
  (visibility = 'public' and permission in ('not-needed', 'granted'))
  or (visibility = 'organisation' and public.is_org_member(organisation_id))
  or public.is_admin()
);

drop policy if exists "public artwork events by visibility" on public.public_artwork_events;
create policy "public artwork events by visibility" on public.public_artwork_events
  for select using (visibility = 'public' or public.is_admin());

drop policy if exists "admins read public art suggestions" on public.public_art_suggestions;
create policy "admins read public art suggestions" on public.public_art_suggestions for select using (public.is_admin());
