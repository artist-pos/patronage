import Link from "next/link";
import { GalleryWithControls } from "@/components/profile/GalleryWithControls";
import { AvailableWorksGrid } from "@/components/profile/AvailableWorksGrid";
import type { GridItem, GridSeriesItem } from "@/components/profile/PortfolioGrid";
import { SoldWorksSection } from "@/components/profile/SoldWorksSection";
import { CollectionSection } from "@/components/profile/CollectionSection";
import { gridImageSrc } from "@/lib/image";
import type { PortfolioImage, Artwork } from "@/types/database";

interface SeriesCard {
  id: string;
  title: string;
  slug: string;
  hero_image_url: string | null;
  artworkCount: number;
  is_featured: boolean;
  position?: number;
  year?: number;
}

interface SoldWork extends Artwork {
  owner_profile: { username: string; full_name: string | null } | null;
}

interface CollectionWork extends Artwork {
  creator_profile: { username: string; full_name: string | null; avatar_url: string | null } | null;
}

interface Props {
  portfolioImages: PortfolioImage[];
  availableWorks: Artwork[];
  soldWorks: SoldWork[];
  collectionWorks: CollectionWork[];
  profileId: string;
  username: string;
  artistName: string;
  artistAvatarUrl?: string | null;
  viewerRole: string | null;
  isOwner: boolean;
  hideSoldSection: boolean;
  displayName: string;
  galleryRowHeight?: number;
  galleryGutter?: number;
  worksRowH?: number;
  worksHGap?: number;
  worksVGap?: number;
  worksLastRowAlign?: "left" | "center" | "right";
  seriesList?: SeriesCard[];
}

function toSeriesItem(s: SeriesCard): GridSeriesItem {
  return {
    _kind: "series" as const,
    id: s.id,
    title: s.title,
    slug: s.slug,
    hero_image_url: s.hero_image_url,
    artworkCount: s.artworkCount,
    is_featured: s.is_featured,
    position: s.position,
    year: s.year,
  };
}

const byPosition = (a: GridItem, b: GridItem) =>
  ((a as { position?: number | null }).position ?? 9999) -
  ((b as { position?: number | null }).position ?? 9999);

/**
 * Profile work sections, per the v2 Artist Profile canvas. The profile is
 * portfolio, storefront and record at once — the split is by CURATION:
 *
 *   Selected work — the curated portfolio voice: featured works + featured
 *   series at hero scale on the feed surface. Availability appears as a chip.
 *
 *   Archive — the complete record: every work, grouped by year, uniform
 *   small tiles. Featured/available works appear here too; the archive is
 *   never partial.
 */
export function WorkTab({
  portfolioImages,
  availableWorks,
  soldWorks,
  collectionWorks,
  profileId,
  username,
  artistName,
  viewerRole,
  isOwner,
  hideSoldSection,
  galleryRowHeight,
  galleryGutter,
  seriesList = [],
}: Props) {
  // ── Selected work: featured works + featured series; when nothing is
  // curated yet, fall back to available works (the storefront default).
  const publicSeries = isOwner ? seriesList : seriesList.filter((s) => s.artworkCount > 0);
  const featuredWorks = portfolioImages.filter((w) => w.is_featured);
  const featuredSeries = publicSeries.filter((s) => s.is_featured);
  const hasCuration = featuredWorks.length > 0 || featuredSeries.length > 0;

  const selectedItems: GridItem[] = hasCuration
    ? ([...featuredSeries.map(toSeriesItem), ...featuredWorks] as GridItem[]).sort(byPosition)
    : (availableWorks.slice(0, 6) as unknown as GridItem[]);

  // Hero — the first selected work gets the full-width treatment, but only
  // when it's landscape: a full-width square or portrait work swallows a
  // whole screen before anything else is visible.
  const heroCandidate = selectedItems[0];
  const heroAR =
    heroCandidate && !("_kind" in heroCandidate)
      ? ((heroCandidate as PortfolioImage).natural_width ?? 0) /
        ((heroCandidate as PortfolioImage).natural_height ?? 1)
      : 0;
  const hero =
    heroCandidate &&
    !("_kind" in heroCandidate) &&
    (heroCandidate as PortfolioImage).url &&
    selectedItems.length > 1 &&
    heroAR >= 1.4
      ? (heroCandidate as PortfolioImage)
      : null;
  const selectedRest = hero ? selectedItems.slice(1) : selectedItems;

  // ── Available — the storefront: EVERY work for sale, so the disclosure's
  // count always matches the profile's "N works available" badge. Featured
  // for-sale works appear here too (as well as in Selected with their chip) —
  // a buyer opening "Available" must see the full inventory, not a remainder.
  const forSaleWorks = availableWorks;

  // ── Archive: everything they made, grouped by year (newest first, undated
  // last). Works now in someone else's collection stay part of the record, so
  // a commission delivered to a client is still in the artist's archive.
  const parted = soldWorks.filter((w) => w.profile_id === profileId && !w.hide_from_archive);
  const archiveItems: GridItem[] = [
    ...publicSeries.map(toSeriesItem),
    ...portfolioImages,
    ...(parted as unknown as GridItem[]),
  ];
  const groups = new Map<number | null, GridItem[]>();
  for (const item of archiveItems) {
    const year = (item as { year?: number | null }).year ?? null;
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year)!.push(item);
  }
  const sortedYears = [...groups.keys()].sort((a, b) => {
    if (a === null) return 1;
    if (b === null) return -1;
    return b - a;
  });
  const archiveCount = archiveItems.length;

  return (
    <div className="space-y-16 py-8">

      {/* ── Selected work — curated portfolio ── */}
      {(selectedItems.length > 0 || isOwner) && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="t-section-label">Selected work</h2>
            {isOwner && (
              <div className="flex items-center gap-4">
                <Link
                  href="/studio/works/new"
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  + Add work
                </Link>
                <Link
                  href="/studio/works"
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                >
                  Manage in Studio
                </Link>
              </div>
            )}
          </div>

          {selectedItems.length === 0 ? (
            isOwner ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Nothing here yet — add a few works to bring your profile to life.
                </p>
                <div className="grid grid-cols-3 gap-3 max-w-md">
                  {[0, 1, 2].map((i) => (
                    <Link
                      key={i}
                      href="/studio/works/new"
                      aria-label="Add work"
                      className="flex aspect-square items-center justify-center border border-dashed border-border bg-muted/30 text-2xl font-light text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                    >
                      +
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Nothing selected yet. Mark works as featured in your studio to
                curate this section. It&rsquo;s the first thing visitors see.
              </p>
            )
          ) : (
            <div className="space-y-6">
              {hero && (
                <div>
                  <Link
                    href={`/${username}/works/${hero.slug ?? hero.id}`}
                    className="pin relative block overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      data-pin-img
                      src={gridImageSrc(hero.url!, hero.thumb_url ?? null)}
                      alt={hero.title ?? "Featured work"}
                      className="block h-auto w-full"
                    />
                    {hero.is_available && (
                      <span className="absolute left-2.5 top-2.5 bg-black px-[7px] py-[3px] text-[9px] font-semibold tracking-[0.04em] text-white">
                        AVAILABLE
                      </span>
                    )}
                  </Link>
                  {(hero.title || hero.year) && (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {[hero.title, hero.year].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
              )}
              {selectedRest.length > 0 && (
                <GalleryWithControls
                  images={selectedRest}
                  username={username}
                  viewerRole={viewerRole}
                  profileId={isOwner ? undefined : profileId}
                  isOwner={isOwner}
                  savedRowHeight={galleryRowHeight ?? 300}
                  savedGutter={galleryGutter}
                  noControls
                />
              )}
            </div>
          )}
        </section>
      )}

      {/* ── More work — Archive / Available / Sold, one pill row, single-select.
             Each pill is a <details name="work-panel">: the shared `name`
             makes the three mutually exclusive natively (opening one closes
             the others; clicking the open one again closes it) — no JS state,
             WorkTab stays a server component.

             The pills are summary-only <details> (no nested content), so a
             pill's own box never changes size when it's toggled active — only
             its border/background/text colour change (font-weight and
             letter-spacing are constant across states). Each panel is instead
             a `w-full` sibling *within the same .work-panels flex container*,
             shown via a `:has()` selector keyed to its pill's [open] state.
             Because hidden panels are `display:none` they don't occupy a flex
             line at all, so the pill row is never a wrap target and can't be
             pushed around — only the one active (w-full) panel ever forces a
             line-break, and always onto its own fresh line below the pills.

             Available holds every for-sale work not already surfaced in
             Selected — without it, a non-featured sale listing was counted in
             "N works available" but rendered nowhere. Archive defaults open
             only when there's no Selected section above (otherwise the
             profile shows no work at all until a click). ── */}
      {(forSaleWorks.length > 0 || soldWorks.length > 0 || archiveCount > 0 || isOwner) && (
        <section>
          <div className="work-panels flex flex-wrap items-center gap-2">
            <span className="t-section-label mr-1">More work</span>

            {archiveCount > 0 && (
              <details name="work-panel" className="js-archive group/archive" open={selectedItems.length === 0}>
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 border border-border bg-card px-3 py-[7px] text-xs font-normal tracking-normal text-muted-foreground transition-colors hover:border-foreground [&::-webkit-details-marker]:hidden group-open/archive:border-foreground group-open/archive:bg-foreground group-open/archive:text-white">
                  <span>Archive</span>
                  <span className="text-muted-foreground group-open/archive:text-white/70">
                    · {archiveCount}, by year
                  </span>
                  <svg
                    aria-hidden
                    width="9" height="9" viewBox="0 0 10 10" fill="none"
                    stroke="currentColor" strokeWidth="1.5" strokeLinecap="square"
                    className="transition-transform group-open/archive:rotate-180"
                  >
                    <path d="M1.5 3.5 L5 7 L8.5 3.5" />
                  </svg>
                </summary>
              </details>
            )}

            {forSaleWorks.length > 0 && (
              <details name="work-panel" className="js-avail group/avail">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 border border-border bg-card px-3 py-[7px] text-xs font-normal tracking-normal text-muted-foreground transition-colors hover:border-foreground [&::-webkit-details-marker]:hidden group-open/avail:border-foreground group-open/avail:bg-foreground group-open/avail:text-white">
                  <span>Available</span>
                  <span className="text-muted-foreground group-open/avail:text-white/70">
                    · {forSaleWorks.length}
                  </span>
                  <svg
                    aria-hidden
                    width="9" height="9" viewBox="0 0 10 10" fill="none"
                    stroke="currentColor" strokeWidth="1.5" strokeLinecap="square"
                    className="transition-transform group-open/avail:rotate-180"
                  >
                    <path d="M1.5 3.5 L5 7 L8.5 3.5" />
                  </svg>
                </summary>
              </details>
            )}

            <SoldWorksSection
              initialWorks={soldWorks}
              isOwner={isOwner}
              hideSoldSection={hideSoldSection}
            />

            {archiveCount > 0 && (
              <div className="js-archive-panel hidden w-full pt-6 [.work-panels:has(.js-archive[open])_&]:block">
                <div className="space-y-8">
                  {sortedYears.map((year) => {
                    const items = groups.get(year)!.sort(byPosition);
                    return (
                      <div key={year ?? "undated"} className="space-y-3">
                        <div className="border-b border-border pb-1.5 text-xs text-muted-foreground">
                          {year ?? "Undated"} · {items.length} work{items.length !== 1 ? "s" : ""}
                        </div>
                        <GalleryWithControls
                          images={items}
                          username={username}
                          viewerRole={viewerRole}
                          profileId={isOwner ? undefined : profileId}
                          isOwner={isOwner}
                          savedRowHeight={320}
                          savedGutter={galleryGutter ?? 6}
                          noControls
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {forSaleWorks.length > 0 && (
              <div className="js-avail-panel hidden w-full pt-6 [.work-panels:has(.js-avail[open])_&]:block">
                <div className="space-y-4">
                  {isOwner && (
                    <div className="flex justify-end">
                      <Link
                        href="/studio/works"
                        className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                      >
                        Manage in Studio
                      </Link>
                    </div>
                  )}
                  {/* Tiles open the commerce modal (buy/enquire), not the
                      artwork detail page — this is the storefront. */}
                  <AvailableWorksGrid
                    artworks={forSaleWorks}
                    artistId={profileId}
                    artistName={artistName}
                    username={username}
                    isOwner={isOwner}
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Collection — works owned but not created by this artist ── */}
      {(isOwner || collectionWorks.some(w => w.collection_visible)) && (
        <CollectionSection
          initialWorks={collectionWorks}
          isOwner={isOwner}
          collectionPublic={true}
        />
      )}

    </div>
  );
}
