// Public art registry reads (migration 240). Server only.
//
// Everything here is the same for every visitor, so reads go through createPublicClient (no cookies) and are
// cached with unstable_cache under the "public-art" tag. RLS limits the anon key to published works and public
// rows, so nothing private can come back from here even by mistake.
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { isGone, metresBetween } from "@/lib/public-art-format";
import type { LocalisedNames } from "@/types/database";

const TAG = "public-art";
const REVALIDATE = 3600;
const MEDIA_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/public-art-media/`;

export interface PaCountry { code: string; slug: string; name: string; names: LocalisedNames }
export interface PaArea { id: string; slug: string; name: string; kind: string; depth: number; path: string[]; lat: number | null; lng: number | null; workCount: number; hasPage: boolean }
export interface PaTypeLabel { label: string; plural: string }

/** One work on a map or in a list. Kept small: a big city sends a couple of thousand of these. */
export interface PaWorkPin {
  id: string;
  code: number;
  slug: string;
  title: string;
  titleKind: "given" | "place" | "none";
  type: string;
  yearStart: number | null;
  yearEnd: number | null;
  circa: boolean;
  status: string;
  statusRecorded: boolean;
  lat: number | null;
  lng: number | null;
  areaId: string;
  artists: string[];
  materials: string | null;
  /** On a region or district page: the slug of the town page the work belongs to, when that's another page. */
  place?: string;
}

const nameOf = (names: LocalisedNames | null | undefined) => names?.en ?? "";

// ── Countries and labels ──────────────────────────────────────────────────────

export const getCountry = unstable_cache(
  async (slug: string): Promise<PaCountry | null> => {
    const { data } = await createPublicClient().from("countries").select("code, slug, names").eq("slug", slug).maybeSingle();
    return data ? { code: data.code, slug: data.slug, names: data.names, name: nameOf(data.names) } : null;
  },
  ["pa-country"],
  { revalidate: REVALIDATE, tags: [TAG] },
);

/** Type wording for a country: (en, country) first, then (en, everywhere). */
export const getTypeLabels = unstable_cache(
  async (countryCode: string): Promise<Record<string, PaTypeLabel>> => {
    const { data } = await createPublicClient()
      .from("public_art_type_labels")
      .select("type_slug, country_code, label, label_plural")
      .eq("lang", "en")
      .or(`country_code.is.null,country_code.eq.${countryCode.replace(/[^A-Za-z]/g, "")}`);
    const out: Record<string, PaTypeLabel> = {};
    for (const r of (data ?? []).sort((a, b) => (a.country_code ? 1 : 0) - (b.country_code ? 1 : 0))) {
      out[r.type_slug] = { label: r.label, plural: r.label_plural };
    }
    return out;
  },
  ["pa-type-labels"],
  { revalidate: REVALIDATE, tags: [TAG] },
);

function toArea(r: {
  id: string; slug: string; names: LocalisedNames; kind: string; depth: number; path: string[];
  lat: number | null; lng: number | null; work_count: number; has_page: boolean;
}): PaArea {
  return { id: r.id, slug: r.slug, name: nameOf(r.names), kind: r.kind, depth: r.depth, path: r.path, lat: r.lat, lng: r.lng, workCount: r.work_count, hasPage: r.has_page };
}
const AREA_COLS = "id, slug, names, kind, depth, path, lat, lng, work_count, has_page";

/**
 * The places to put on a map or in a ranking. A district's count takes in the towns inside it, so one whose works are
 * mostly in towns with their own pages would show the same works twice; it's left out. One that holds most of its own
 * works (Taupō, Kaikōura) stays.
 */
function standalone(pages: PaArea[]): PaArea[] {
  return pages.filter((a) => {
    if (a.kind !== "district") return true;
    const inTowns = pages.filter((p) => p.kind !== "district" && p.path.includes(a.id)).reduce((n, p) => n + p.workCount, 0);
    return inTowns * 2 <= a.workCount;
  });
}

// ── Country page ──────────────────────────────────────────────────────────────

export interface PaCountryPage {
  total: number;
  regions: { area: PaArea; places: PaArea[] }[];
  places: PaArea[];
  /** Without districts that only repeat their towns. */
  mainPlaces: PaArea[];
  types: { type: string; works: number }[];
  sources: number;
}

export const getCountryPage = unstable_cache(
  async (countryCode: string): Promise<PaCountryPage> => {
    const db = createPublicClient();
    const [{ data: areas }, { data: types }, { count: sources }] = await Promise.all([
      db.from("geo_areas").select(AREA_COLS).eq("country_code", countryCode).or("depth.eq.1,has_page.eq.true").limit(5000),
      db.from("public_art_type_counts").select("type_slug, works").eq("country_code", countryCode),
      db.from("public_art_sources").select("id", { count: "exact", head: true }).neq("use", "internal").or(`country_code.is.null,country_code.eq.${countryCode.replace(/[^A-Za-z]/g, "")}`),
    ]);
    const all = (areas ?? []).map(toArea);
    const regions = all.filter((a) => a.depth === 1).sort((a, b) => a.name.localeCompare(b.name));
    const places = all.filter((a) => a.hasPage && a.workCount > 0).sort((a, b) => b.workCount - a.workCount);
    const mainPlaces = standalone(places);
    return {
      total: regions.reduce((n, r) => n + r.workCount, 0),
      regions: regions.map((area) => ({ area, places: mainPlaces.filter((p) => p.path[0] === area.id || p.id === area.id) })),
      places,
      mainPlaces,
      types: (types ?? []).map((t) => ({ type: t.type_slug, works: t.works })).sort((a, b) => b.works - a.works),
      sources: sources ?? 0,
    };
  },
  ["pa-country-page-2"],
  { revalidate: REVALIDATE, tags: [TAG] },
);

// ── Explore card ──────────────────────────────────────────────────────────────

export interface PaExploreCard {
  /** The region on the map; null for the whole country. */
  region: { slug: string; name: string; works: number } | null;
  regions: { slug: string; name: string }[];
  pins: { id: string; lat: number; lng: number; gone: boolean }[];
  /** The largest towns and cities on the map. */
  places: { slug: string; name: string; works: number }[];
  /** Works in the whole country. */
  total: number;
}

/** The small map on /feed, for the country or one region. Pins are thinned to one per map-sized grid cell, to stay a few KB. */
export const getExploreCard = unstable_cache(
  async (regionSlug: string | null): Promise<PaExploreCard | null> => {
    const db = createPublicClient();
    const { data } = await db.from("geo_areas").select(AREA_COLS).eq("country_code", "NZ").or("depth.eq.1,has_page.eq.true").limit(5000);
    const areas = (data ?? []).map(toArea);
    const regions = areas.filter((a) => a.depth === 1 && a.workCount > 0).sort((a, b) => a.name.localeCompare(b.name));
    const region = regionSlug ? regions.find((a) => a.slug === regionSlug) : null;
    if (region === undefined || !regions.length) return null;

    const within = region ? areas.filter((a) => a.id === region.id || a.path[0] === region.id) : areas;
    const total = regions.reduce((n, a) => n + a.workCount, 0);
    const pages = Math.ceil(((region ?? { workCount: total }).workCount + 1) / 1000);
    const pageIds = within.filter((a) => a.hasPage).map((a) => a.id);
    const works = (
      await Promise.all(
        Array.from({ length: pages }, async (_, i) => {
          const base = db.from("public_artworks").select("id, lat, lng, status").eq("country_code", "NZ").is("merged_into", null).not("lat", "is", null);
          const { data: rows, error } = await (region ? base.in("page_area_id", pageIds) : base).order("short_code").range(i * 1000, i * 1000 + 999);
          if (error) throw error; // Better no card than an hour of a half-empty one.
          return rows as { id: string; lat: number; lng: number; status: string }[];
        }),
      )
    ).flat();

    const mid = (xs: number[], f: number) => [...xs].sort((a, b) => a - b)[Math.floor(f * (xs.length - 1))] ?? 0;
    const lats = works.map((w) => w.lat), lngs = works.map((w) => w.lng);
    const cellLat = Math.max((mid(lats, 0.98) - mid(lats, 0.02)) / 40, 1e-5), cellLng = Math.max((mid(lngs, 0.98) - mid(lngs, 0.02)) / 40, 1e-5);
    const cells = new Map<string, PaExploreCard["pins"][number]>();
    for (const w of works) {
      const k = `${Math.round(w.lat / cellLat)}|${Math.round(w.lng / cellLng)}`;
      if (!cells.has(k)) cells.set(k, { id: String(cells.size), lat: +w.lat.toFixed(4), lng: +w.lng.toFixed(4), gone: isGone(w.status) });
    }
    return {
      region: region ? { slug: region.slug, name: region.name, works: region.workCount } : null,
      regions: regions.map((a) => ({ slug: a.slug, name: a.name })),
      pins: [...cells.values()],
      places: standalone(within.filter((a) => a.hasPage && a.workCount > 0))
        .sort((a, b) => b.workCount - a.workCount)
        .slice(0, 3)
        .map((a) => ({ slug: a.slug, name: a.name, works: a.workCount })),
      total,
    };
  },
  ["pa-explore-card-3"],
  { revalidate: REVALIDATE, tags: [TAG] },
);

// ── Place page ────────────────────────────────────────────────────────────────

const PIN_COLS =
  "id, short_code, slug, title_display, title_kind, type_slug, year_start, year_end, year_circa, status, status_recorded, lat, lng, area_id, materials, public_artwork_artists(name_as_credited, position)";

type PinRow = {
  id: string; short_code: number; slug: string; title_display: string; title_kind: PaWorkPin["titleKind"]; type_slug: string;
  year_start: number | null; year_end: number | null; year_circa: boolean; status: string; status_recorded: boolean;
  lat: number | null; lng: number | null; area_id: string; materials: string | null;
  public_artwork_artists: { name_as_credited: string; position: number }[];
};

function toPin(r: PinRow): PaWorkPin {
  return {
    id: r.id, code: r.short_code, slug: r.slug, title: r.title_display, titleKind: r.title_kind, type: r.type_slug,
    yearStart: r.year_start, yearEnd: r.year_end, circa: r.year_circa, status: r.status, statusRecorded: r.status_recorded,
    lat: r.lat, lng: r.lng, areaId: r.area_id, materials: r.materials,
    artists: [...(r.public_artwork_artists ?? [])].sort((a, b) => a.position - b.position).map((a) => a.name_as_credited),
  };
}

export interface PaPlacePage {
  place: PaArea;
  /** On a region or district page: the names of the town pages its works belong to, by slug. */
  places: Record<string, string>;
  suburbs: Record<string, string>;
  works: PaWorkPin[];
}

/** A town, district or region with all its works, those in the towns inside it included, so the page matches its count. */
export const getPlacePage = unstable_cache(
  async (countryCode: string, placeSlug: string, isRegion = false): Promise<PaPlacePage | null> => {
    const db = createPublicClient();
    const bySlug = db.from("geo_areas").select(AREA_COLS).eq("country_code", countryCode).eq("slug", placeSlug);
    const { data: placeRow } = await (isRegion ? bySlug.eq("depth", 1) : bySlug.eq("has_page", true)).maybeSingle();
    if (!placeRow) return null;
    const place = toArea(placeRow);
    const { data: insideRows, error: insideError } = isRegion || place.kind === "district"
      ? await db.from("geo_areas").select(AREA_COLS).eq("country_code", countryCode).eq("has_page", true).contains("path", [place.id])
      : { data: [], error: null };
    if (insideError) throw insideError;
    const inside = new Map((insideRows ?? []).map(toArea).map((a) => [a.id, a]));

    const works: PaWorkPin[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from("public_artworks").select(`page_area_id, ${PIN_COLS}`).in("page_area_id", [place.id, ...inside.keys()]).is("merged_into", null).order("short_code").range(from, from + 999);
      if (error) throw error;
      for (const r of data as unknown as (PinRow & { page_area_id: string })[]) {
        const town = inside.get(r.page_area_id);
        works.push(town ? { ...toPin(r), place: town.slug } : toPin(r));
      }
      if (data.length < 1000) break;
    }

    // In batches: a region has hundreds of suburbs, too many ids for one address.
    const areaIds = [...new Set(works.map((w) => w.areaId))];
    const batches = Array.from({ length: Math.ceil(areaIds.length / 100) }, (_, i) => areaIds.slice(i * 100, i * 100 + 100));
    const areaRows = (await Promise.all(batches.map((ids) => db.from("geo_areas").select("id, names, kind").in("id", ids)))).flatMap((r) => r.data ?? []);
    const suburbs: Record<string, string> = {};
    for (const a of areaRows) if (a.kind === "suburb") suburbs[a.id] = nameOf(a.names);
    return { place, places: Object.fromEntries([...inside.values()].map((a) => [a.slug, a.name])), suburbs, works };
  },
  ["pa-place-page-2"],
  { revalidate: REVALIDATE, tags: [TAG] },
);

// ── Work page ─────────────────────────────────────────────────────────────────

export interface PaWorkPage {
  work: PaWorkPin & {
    titleRaw: string | null;
    dimensions: string | null;
    statusRaw: string | null;
    precision: "exact" | "street" | "locality" | "area";
    wikidata: string | null;
    isIndexable: boolean;
  };
  place: PaArea;
  area: PaArea | null;
  credits: { name: string; artistId: string; role: string; profileUsername: string | null }[];
  sources: { name: string; licence: string; url: string | null; open: boolean }[];
  media: { url: string; photographer: string | null; licence: string | null; alt: string | null; caption: string | null }[];
  events: { kind: string; on: string | null; precision: string; summary: string }[];
  organisations: { role: string; name: string; username: string | null; startsOn: string | null; endsOn: string | null }[];
  nearby: (PaWorkPin & { metres: number; placeSlug: string })[];
  byArtist: { artist: string; works: (PaWorkPin & { placeSlug: string; placeName: string })[] }[];
}

export const getWorkPage = unstable_cache(
  async (countryCode: string, placeSlug: string, workSlug: string): Promise<PaWorkPage | null> => {
    const db = createPublicClient();
    const { data: placeRow } = await db.from("geo_areas").select(AREA_COLS).eq("country_code", countryCode).eq("slug", placeSlug).eq("has_page", true).maybeSingle();
    if (!placeRow) return null;
    const place = toArea(placeRow);
    const { data: w } = await db
      .from("public_artworks")
      .select(`${PIN_COLS}, title, dimensions, status_raw, location_precision, wikidata, is_indexable, merged_into,
        public_artwork_source_links(url, public_art_sources(name, licence, use)),
        credits:public_artwork_artists(artist_id, role, position, name_as_credited, public_art_artists(profile_id))`)
      .eq("page_area_id", place.id)
      .eq("slug", workSlug)
      .maybeSingle();
    if (!w || w.merged_into) return null;
    const row = w as unknown as PinRow & {
      title: string | null; dimensions: string | null; status_raw: string | null; location_precision: PaWorkPage["work"]["precision"];
      wikidata: string | null; is_indexable: boolean;
      public_artwork_source_links: { url: string | null; public_art_sources: { name: string; licence: string; use: string } | null }[];
      credits: { artist_id: string; role: string; position: number; name_as_credited: string; public_art_artists: { profile_id: string | null } | null }[];
    };
    const pin = toPin(row);

    const creditRows = [...row.credits].sort((a, b) => a.position - b.position);
    const profileIds = creditRows.map((c) => c.public_art_artists?.profile_id).filter((x): x is string => !!x);
    const artistIds = creditRows.map((c) => c.artist_id);

    const [areaRes, mediaRes, eventRes, orgRes, profileRes, nearRes, byRes] = await Promise.all([
      pin.areaId === place.id ? Promise.resolve({ data: placeRow }) : db.from("geo_areas").select(AREA_COLS).eq("id", pin.areaId).maybeSingle(),
      db.from("public_artwork_media").select("storage_path, url, photographer, licence, alt_text, caption, position").eq("artwork_id", pin.id).eq("visibility", "public").order("position"),
      db.from("public_artwork_events").select("kind, occurred_on, occurred_on_precision, summary").eq("artwork_id", pin.id).order("occurred_on", { ascending: true, nullsFirst: true }),
      db.from("public_artwork_organisations").select("organisation_id, role, starts_on, ends_on").eq("artwork_id", pin.id),
      profileIds.length ? db.from("profiles").select("id, username").in("id", profileIds) : Promise.resolve({ data: [] as { id: string; username: string }[] }),
      pin.lat != null && pin.lng != null
        ? db.from("public_artworks").select(`${PIN_COLS}, page:geo_areas!public_artworks_page_area_id_fkey(slug)`)
            .eq("country_code", countryCode).is("merged_into", null).neq("id", pin.id)
            .gte("lat", pin.lat - 0.015).lte("lat", pin.lat + 0.015).gte("lng", pin.lng - 0.02).lte("lng", pin.lng + 0.02).limit(200)
        : Promise.resolve({ data: [] }),
      artistIds.length
        ? db.from("public_artwork_artists").select(`artist_id, name_as_credited, public_artworks!inner(${PIN_COLS}, merged_into, page:geo_areas!public_artworks_page_area_id_fkey(slug, names))`)
            .in("artist_id", artistIds).neq("artwork_id", pin.id).limit(60)
        : Promise.resolve({ data: [] }),
    ]);

    const orgRows = (orgRes.data ?? []) as { organisation_id: string; role: string; starts_on: string | null; ends_on: string | null }[];
    const { data: orgProfiles } = orgRows.length
      ? await db.from("profiles").select("id, username, full_name").in("id", orgRows.map((o) => o.organisation_id))
      : { data: [] as { id: string; username: string; full_name: string | null }[] };

    const usernameById = new Map((profileRes.data ?? []).map((p) => [p.id, p.username]));
    const here = { lat: pin.lat ?? 0, lng: pin.lng ?? 0 };
    type NearRow = PinRow & { page: { slug: string } | null };
    const nearby = ((nearRes.data ?? []) as unknown as NearRow[])
      .filter((r) => r.lat != null && r.lng != null)
      .map((r) => ({ ...toPin(r), placeSlug: r.page?.slug ?? placeSlug, metres: metresBetween(here, { lat: r.lat!, lng: r.lng! }) }))
      .sort((a, b) => a.metres - b.metres)
      .slice(0, 6);

    type ByRow = { artist_id: string; name_as_credited: string; public_artworks: (PinRow & { merged_into: string | null; page: { slug: string; names: LocalisedNames } | null }) | null };
    const byArtist = creditRows.map((c) => ({
      artist: c.name_as_credited,
      works: ((byRes.data ?? []) as unknown as ByRow[])
        .filter((b) => b.artist_id === c.artist_id && b.public_artworks && !b.public_artworks.merged_into)
        .map((b) => ({ ...toPin(b.public_artworks!), placeSlug: b.public_artworks!.page?.slug ?? placeSlug, placeName: nameOf(b.public_artworks!.page?.names) }))
        .sort((a, b) => (b.yearStart ?? 0) - (a.yearStart ?? 0))
        .slice(0, 12),
    })).filter((g) => g.works.length);

    return {
      work: {
        ...pin, titleRaw: row.title, dimensions: row.dimensions, statusRaw: row.status_raw, precision: row.location_precision,
        wikidata: row.wikidata, isIndexable: row.is_indexable,
      },
      place,
      area: areaRes.data && areaRes.data.id !== place.id ? toArea(areaRes.data) : null,
      credits: creditRows.map((c) => ({
        name: c.name_as_credited, artistId: c.artist_id, role: c.role,
        profileUsername: c.public_art_artists?.profile_id ? usernameById.get(c.public_art_artists.profile_id) ?? null : null,
      })),
      sources: row.public_artwork_source_links
        .filter((l) => l.public_art_sources && l.public_art_sources.use !== "internal")
        .map((l) => ({ name: l.public_art_sources!.name, licence: l.public_art_sources!.licence, url: l.url, open: l.public_art_sources!.use === "full" })),
      media: (mediaRes.data ?? []).map((m) => ({
        url: m.storage_path ? MEDIA_BASE + m.storage_path : m.url!, photographer: m.photographer, licence: m.licence, alt: m.alt_text, caption: m.caption,
      })),
      events: (eventRes.data ?? []).map((e) => ({ kind: e.kind, on: e.occurred_on, precision: e.occurred_on_precision, summary: e.summary })),
      organisations: orgRows.map((o) => {
        const p = (orgProfiles ?? []).find((x) => x.id === o.organisation_id);
        return { role: o.role, name: p?.full_name || p?.username || "", username: p?.username ?? null, startsOn: o.starts_on, endsOn: o.ends_on };
      }),
      nearby,
      byArtist,
    };
  },
  ["pa-work-page"],
  { revalidate: REVALIDATE, tags: [TAG] },
);

// ── Addresses ─────────────────────────────────────────────────────────────────

/** The current address of a work, by short code (for /a/<code>) or by id. */
export async function getWorkPath(by: { code: number } | { id: string }): Promise<string | null> {
  const db = createPublicClient();
  let q = db.from("public_artworks").select("slug, merged_into, country_code, page:geo_areas!public_artworks_page_area_id_fkey(slug)");
  q = "code" in by ? q.eq("short_code", by.code) : q.eq("id", by.id);
  const { data } = await q.maybeSingle();
  if (!data) return null;
  const row = data as unknown as { slug: string; merged_into: string | null; country_code: string; page: { slug: string } | null };
  if (row.merged_into) return getWorkPath({ id: row.merged_into });
  const { data: c } = await db.from("countries").select("slug").eq("code", row.country_code).maybeSingle();
  return c && row.page ? `/public-art/${c.slug}/${row.page.slug}/${row.slug}` : null;
}

/** An old address that now points elsewhere (renamed slug, merged duplicate). */
export async function findRedirect(path: string): Promise<string | null> {
  const { data } = await createPublicClient().from("public_artwork_redirects").select("artwork_id").eq("old_path", path).maybeSingle();
  return data ? getWorkPath({ id: data.artwork_id }) : null;
}

/** The work an edit or photo is about, by short code, with the values the form starts from. */
export interface PaSuggestWork {
  id: string; code: number; title: string; titleRaw: string | null; artists: string; place: string; countryCode: string;
  type: string; year: number | null; materials: string | null; lat: number | null; lng: number | null;
}

export async function getWorkForSuggest(code: number): Promise<PaSuggestWork | null> {
  const { data } = await createPublicClient()
    .from("public_artworks")
    .select("id, short_code, title, title_display, type_slug, year_start, materials, country_code, lat, lng, public_artwork_artists(name_as_credited, position), page:geo_areas!public_artworks_page_area_id_fkey(names)")
    .eq("short_code", code)
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as {
    id: string; short_code: number; title: string | null; title_display: string; type_slug: string; year_start: number | null; materials: string | null;
    country_code: string; lat: number | null; lng: number | null; public_artwork_artists: { name_as_credited: string; position: number }[]; page: { names: LocalisedNames } | null;
  };
  return {
    id: r.id, code: r.short_code, title: r.title_display, titleRaw: r.title, place: nameOf(r.page?.names), countryCode: r.country_code,
    type: r.type_slug, year: r.year_start, materials: r.materials, lat: r.lat, lng: r.lng,
    artists: [...r.public_artwork_artists].sort((a, b) => a.position - b.position).map((a) => a.name_as_credited).join(", "),
  };
}

/** Types offered in the Suggest a work form, for a country. */
export const getSuggestTypes = unstable_cache(
  async (countryCode: string): Promise<{ slug: string; label: string }[]> => {
    const db = createPublicClient();
    const [{ data: types }, labels] = await Promise.all([
      db.from("public_art_types").select("slug, sort_order").eq("status", "active").order("sort_order"),
      getTypeLabels(countryCode),
    ]);
    return (types ?? []).map((t) => ({ slug: t.slug, label: labels[t.slug]?.label ?? t.slug }));
  },
  ["pa-suggest-types"],
  { revalidate: REVALIDATE, tags: [TAG] },
);
