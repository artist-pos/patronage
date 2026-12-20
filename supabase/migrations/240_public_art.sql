-- 240 — Public art registry
--
-- The national record of public artworks behind /public-art: places, works, their artists and sources,
-- public suggestions, and a coverage view per district. Built for any country; only New Zealand is loaded.
--
-- Addresses are permanent: /public-art/<country_slug>/<place slug>/<work slug>, plus a short link
-- /a/<short_code> for plaques. Never change a published slug; add a redirect instead.
--
-- Location is a chain, never a city alone: country → region → district → locality → suburb → coordinates.
-- A work outside any town is placed by its district. Plan: "Public art in Aotearoa: plan" (doc).
--
-- Run manually in the Supabase SQL Editor. The data load is a separate step
-- (prototypes/culture-mode/tools, after the validation report's fixes).

-- ── Places ──────────────────────────────────────────────────────────────────
-- The address level under a country: a city, town, village or hamlet, or a district for works outside towns.
-- Linked to the existing regions table, and to cities where the same place exists there (artist locations).
create table if not exists public.public_art_places (
  id            uuid primary key default gen_random_uuid(),
  country_code  text not null default 'NZ' check (country_code ~ '^[A-Z]{2}$'),
  country_slug  text not null default 'new-zealand',
  slug          text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name          text not null,
  name_maori    text,
  kind          text not null check (kind in ('city', 'town', 'village', 'hamlet', 'district')),
  region_id     uuid references public.regions(id) on delete set null,
  district      text,                       -- territorial authority, e.g. 'Westland District'
  city_id       uuid references public.cities(id) on delete set null,
  lat           double precision,
  lng           double precision,
  created_at    timestamptz not null default now(),
  unique (country_slug, slug)
);
comment on table public.public_art_places is
  'Address level for public art pages (/public-art/<country_slug>/<slug>). Public read; written by import and admin.';

-- ── Works ───────────────────────────────────────────────────────────────────
create table if not exists public.public_artworks (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,                -- 'art-123' from the merged dataset
  short_code    bigint generated always as identity unique,  -- /a/<short_code> on plaques
  place_id      uuid not null references public.public_art_places(id) on delete restrict,
  slug          text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  merged_from   text[] not null default '{}',  -- legacy ids of duplicate records folded into this one
  title         text,                       -- as the source wrote it; null when untitled
  -- 'given' = a real title; 'place' = a street or place name standing in for one ("Welles St");
  -- 'none' = untitled. Only 'given' titles count towards indexing.
  title_kind    text not null default 'given' check (title_kind in ('given', 'place', 'none')),
  title_display text not null,              -- what pages show: the title, "Mural on Welles Street", "Untitled sculpture"
  type          text not null default 'other'
                check (type in ('sculpture', 'statue', 'memorial', 'fountain', 'mural', 'mosaic', 'window', 'painted-box', 'pou', 'other')),
  type_raw      text,                       -- as the source wrote it
  year          integer check (year is null or year between 1000 and 2100),
  materials     text,
  dimensions    text,
  status        text not null default 'standing'
                check (status in ('standing', 'partly-visible', 'in-progress', 'covered', 'removed', 'destroyed', 'in-storage', 'lost', 'private')),
  status_raw    text,
  -- Most sources record no status, so 'standing' often means "not known to be gone". When false,
  -- pages say "last recorded" rather than promise the work is there.
  status_recorded boolean not null default false,
  -- The location chain. Country and coordinates are required; the rest may be empty.
  country_code  text not null default 'NZ',
  region_id     uuid references public.regions(id) on delete set null,
  district      text,
  locality      text,
  suburb        text,
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  -- True for points shared by several works or given to fewer than four decimals: a town centre or
  -- street stand-in, not the work's spot. Pages say "approximate location".
  location_approximate boolean not null default false,
  wikidata      text check (wikidata is null or wikidata ~ '^Q[0-9]+$'),
  -- Indexed in search only with a title, a named artist and two of year, materials, size, place.
  -- Recomputed by the import and on every edit; see the plan's indexing rules.
  is_indexable  boolean not null default false,
  is_published  boolean not null default true,
  -- Why an unpublished record is held back: plaques and boards are not artworks; indoor works are not public.
  hidden_reason text check (hidden_reason is null or hidden_reason in ('not-artwork', 'indoor', 'duplicate', 'licence', 'review')),
  -- An artist's claim adds to the record; it never decides whether the record exists.
  claimed_by    uuid references public.profiles(id) on delete set null,
  claimed_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (place_id, slug)
);
create index if not exists public_artworks_place_idx on public.public_artworks (place_id);
create index if not exists public_artworks_region_idx on public.public_artworks (region_id);
create index if not exists public_artworks_district_idx on public.public_artworks (district);
create index if not exists public_artworks_indexable_idx on public.public_artworks (is_indexable) where is_indexable;
create index if not exists public_artworks_latlng_idx on public.public_artworks (lat, lng);
comment on table public.public_artworks is
  'One public artwork. Public read when published; written by import, admin and accepted suggestions.';

-- Addresses that used to point at a work (a renamed slug, a merged duplicate). Pages redirect from these.
create table if not exists public.public_artwork_redirects (
  old_path      text primary key,           -- '/public-art/new-zealand/wellington/old-slug'
  artwork_id    uuid not null references public.public_artworks(id) on delete cascade,
  created_at    timestamptz not null default now()
);

-- ── Artists ─────────────────────────────────────────────────────────────────
-- Names as recorded, in order. profile_id is set when the artist is on Patronage.
create table if not exists public.public_artwork_artists (
  artwork_id    uuid not null references public.public_artworks(id) on delete cascade,
  position      smallint not null default 0,
  name          text not null,
  profile_id    uuid references public.profiles(id) on delete set null,
  primary key (artwork_id, position)
);
create index if not exists public_artwork_artists_profile_idx on public.public_artwork_artists (profile_id) where profile_id is not null;
create index if not exists public_artwork_artists_name_idx on public.public_artwork_artists (lower(name));

-- ── Sources ─────────────────────────────────────────────────────────────────
-- Every record keeps where each fact came from, with its licence. 'Facts only' sources lend no text or images.
create table if not exists public.public_artwork_sources (
  id            uuid primary key default gen_random_uuid(),
  artwork_id    uuid not null references public.public_artworks(id) on delete cascade,
  name          text not null,              -- 'Christchurch City Council', 'Community suggestion'
  url           text check (url is null or url ~ '^https?://'),
  licence       text not null,              -- 'CC BY 4.0', 'ODbL 1.0', 'CC0 1.0', 'Facts only', 'Contributor licence'
  licence_url   text,
  is_open       boolean not null default false,
  retrieved_at  date,
  created_at    timestamptz not null default now()
);
create index if not exists public_artwork_sources_artwork_idx on public.public_artwork_sources (artwork_id);

-- ── Suggestions ("Suggest a work") ──────────────────────────────────────────
-- Same pattern as event_tips and opportunity tips: written only by the server action (spam guards there),
-- read and reviewed by admins. Accepted suggestions become works or edits, keeping their provenance.
create table if not exists public.public_art_suggestions (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('new', 'correction', 'information', 'own-work')),
  artwork_id          uuid references public.public_artworks(id) on delete set null,  -- null for a new work
  title               text check (title is null or char_length(title) <= 200),
  artist              text check (artist is null or char_length(artist) <= 200),
  type                text,
  year                integer check (year is null or year between 1000 and 2100),
  materials           text check (materials is null or char_length(materials) <= 300),
  lat                 double precision,
  lng                 double precision,
  address             text check (address is null or char_length(address) <= 300),
  details             text check (details is null or char_length(details) <= 2000),
  source_url          text check (source_url is null or (source_url ~ '^https?://' and char_length(source_url) <= 500)),
  photo_path          text,                 -- private storage until reviewed
  photo_licence_given boolean not null default false,  -- contributor took it and licenses Patronage to show it
  submitter_email     text check (submitter_email is null or char_length(submitter_email) <= 254),
  submitter_profile_id uuid references public.profiles(id) on delete set null,
  status              text not null default 'new' check (status in ('new', 'accepted', 'dismissed', 'duplicate')),
  reviewed_by         uuid references public.profiles(id) on delete set null,
  reviewed_at         timestamptz,
  created_at          timestamptz not null default now(),
  check (kind = 'new' or kind = 'own-work' or artwork_id is not null)
);
create index if not exists public_art_suggestions_status_idx on public.public_art_suggestions (status, created_at desc);

-- ── Coverage per district (internal) ────────────────────────────────────────
-- Counts records and how complete they are, to rate districts emerging / developing / established
-- and to direct research and photography. Admin only.
create or replace view public.public_art_district_coverage
with (security_invoker = true) as
select
  w.country_code,
  w.district,
  r.slug                                                     as region_slug,
  count(*)                                                   as works,
  count(*) filter (where w.status = 'standing')              as standing,
  count(*) filter (where w.title is not null)                as titled,
  count(*) filter (where exists (select 1 from public.public_artwork_artists a where a.artwork_id = w.id)) as attributed,
  count(*) filter (where w.year is not null)                 as dated,
  count(*) filter (where not w.location_approximate)         as precisely_located,
  count(*) filter (where w.status_recorded)                  as status_recorded,
  count(*) filter (where w.is_indexable)                     as indexable,
  count(*) filter (where w.claimed_by is not null)           as claimed
from public.public_artworks w
left join public.regions r on r.id = w.region_id
group by w.country_code, w.district, r.slug;

-- ── Row level security ──────────────────────────────────────────────────────
alter table public.public_art_places        enable row level security;
alter table public.public_artworks          enable row level security;
alter table public.public_artwork_redirects enable row level security;
alter table public.public_artwork_artists   enable row level security;
alter table public.public_artwork_sources   enable row level security;
alter table public.public_art_suggestions   enable row level security;

drop policy if exists "public art places are publicly readable" on public.public_art_places;
create policy "public art places are publicly readable" on public.public_art_places for select using (true);

drop policy if exists "published public artworks are publicly readable" on public.public_artworks;
create policy "published public artworks are publicly readable" on public.public_artworks for select using (is_published or is_admin());

drop policy if exists "public artwork redirects are publicly readable" on public.public_artwork_redirects;
create policy "public artwork redirects are publicly readable" on public.public_artwork_redirects for select using (true);

drop policy if exists "public artwork artists are publicly readable" on public.public_artwork_artists;
create policy "public artwork artists are publicly readable" on public.public_artwork_artists for select using (true);

drop policy if exists "public artwork sources are publicly readable" on public.public_artwork_sources;
create policy "public artwork sources are publicly readable" on public.public_artwork_sources for select using (true);

-- Suggestions: no public policies. Inserted by the server action with the service role; admins read them.
drop policy if exists "admins read public art suggestions" on public.public_art_suggestions;
create policy "admins read public art suggestions" on public.public_art_suggestions for select using (is_admin());
