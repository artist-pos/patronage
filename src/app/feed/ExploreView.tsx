import Link from "next/link";
import { Suspense } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfileById } from "@/lib/profiles";
import { getLatestUpdates, getUpcomingEvents, parseFeedKinds, type FeedFilters } from "@/lib/feed";
import { getArtistProjects } from "@/lib/projects";
import { CreateUpdateModal } from "@/components/feed/CreateUpdateModal";
import { InfiniteFeed } from "@/components/feed/InfiniteFeed";
import { ExploreSidebar } from "@/components/feed/ExploreSidebar";
import { AddEventPrompt } from "@/components/feed/AddEventPrompt";
import { EventsBlock, ClosingBlock } from "@/components/feed/ExploreBlocks";
import { WorksJustifiedGrid } from "@/components/feed/WorksJustifiedGrid";
import { WorksControls } from "@/components/feed/WorksControls";
import { getAvailableWorksForGrid, type WorksSort } from "@/lib/works";
import { getSellableSellerIds } from "@/lib/commerce/eligibility";
import { getCitiesWithRegions, getRegions } from "@/lib/regions";
import { DISCIPLINE_OPTIONS } from "@/lib/disciplines";

/** Open calls closing in the next seven days, for This week. Same for everyone. */
const getClosingThisWeekCount = unstable_cache(
  async (): Promise<number> => {
    const supabase = createPublicClient();
    const today = new Date().toISOString().split("T")[0];
    const week = new Date(Date.now() + 7 * 86_400_000).toISOString().split("T")[0];
    const { count } = await supabase
      .from("opportunities")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
      .eq("status", "published")
      .gte("deadline", today)
      .lte("deadline", week);
    return count ?? 0;
  },
  ["explore-closing-week"],
  { revalidate: 300, tags: ["opportunities"] },
);
import { TrackedNavLink } from "@/components/analytics/TrackedNavLink";
import { JoinButton } from "@/components/auth/JoinButton";
import type { JoinCity } from "@/components/auth/JoinModal";

/**
 * Explore: studio updates and work for sale as two tabs of one page. Rendered
 * by /feed ("Studio updates") and /works ("For sale") so each tab keeps its own
 * URL, title and search presence while sharing the header, tabs and join
 * prompt. Not a route itself — the page files pick the tab.
 */

const INITIAL_COUNT = 10;

// One available work as the Explore pin query returns it.
interface PinWorkRow {
  id: string;
  url: string;
  thumb_url: string | null;
  title: string | null;
  year: number | null;
  edition: string | null;
  price_cents: number | null;
  price_currency: string | null;
  is_poa: boolean | null;
  hide_price: boolean | null;
  profile: { id: string; username: string | null; full_name: string | null } | null;
}

// v2 Explore is a visual feed (studio updates + available works). Artists,
// opportunities and articles each have a canonical browse surface — the
// filter tabs route there instead of re-rendering them as pin walls here.
const EXPLORE_FILTERS = ["all", "updates"] as const;
type ExploreFilter = (typeof EXPLORE_FILTERS)[number];

export interface ExploreParams {
  sort?: string;
  medium?: string;
  wlayout?: string;
  audience?: string;
  filter?: string;
  /** Explore sidebar (227): comma-separated kinds, a discipline, a region id. */
  kind?: string;
  discipline?: string;
  region?: string;
}

export async function ExploreView({ tab, params }: { tab: "feed" | "works"; params: ExploreParams }) {
  const {
    sort = "recent",
    medium,
    wlayout = "justified",
    audience = "everyone",
    filter: rawFilter = "all",
  } = params;

  // Sidebar filters, validated so a hand-edited URL can't reach the query.
  const feedFilters: FeedFilters = {
    kinds: parseFeedKinds(params.kind),
    discipline: DISCIPLINE_OPTIONS.some((d) => d.value === params.discipline) ? params.discipline : undefined,
    regionId: params.region && /^[0-9a-f-]{36}$/i.test(params.region) ? params.region : undefined,
  };
  const filterQuery = new URLSearchParams(
    Object.entries({
      kind: feedFilters.kinds?.join(",") || "",
      discipline: feedFilters.discipline ?? "",
      region: feedFilters.regionId ?? "",
    }).filter(([, v]) => v),
  ).toString();
  const filtered = !!filterQuery;

  const activeTab = tab;
  const filter: ExploreFilter = (EXPLORE_FILTERS as readonly string[]).includes(rawFilter)
    ? (rawFilter as ExploreFilter)
    : "all";
  const worksLayout = wlayout === "list" ? "list" : "justified";
  const feedAudience =
    audience === "subscribed" ? "subscribed" : audience === "following" ? "following" : "everyone";

  const supabase = await createClient();

  const wantsUpdates = filter === "all" || filter === "updates";

  // Auth — request-deduped with the Header. Started here, awaited far below, so
  // the public queries that follow overlap it instead of queuing behind it.
  const authPromise = getServerUser();
  // Taxonomy, cached for a day; only signed-out visitors (the join popup) use it.
  const citiesPromise = getCitiesWithRegions();

  // The "everyone" feed is the one query that DOES depend on auth: signed-out
  // viewers get admin-moderated updates filtered out (migration 177), signed-in
  // viewers see everything. Chained off authPromise so it fires the moment the
  // user resolves, rather than waiting on the profile round-trip too.
  const everyoneFeedPromise =
    activeTab === "feed" && feedAudience === "everyone" && wantsUpdates
      ? authPromise.then(({ user }) => getLatestUpdates(INITIAL_COUNT, 0, undefined, !!user, feedFilters))
      : null;

  // ── Public queries — these don't depend on auth at all, so they start
  // immediately and run alongside the auth round-trip above.

  // ── Explore extras — available works thread through the update masonry so
  // the "All" feed stays visual: studio updates + art for sale, nothing else.
  const wantExtras = activeTab === "feed" && feedAudience === "everyone" && filter === "all" && !filtered;
  const explorePinsPromise: PromiseLike<import("@/components/feed/ExplorePinCards").ExplorePin[]> =
    wantExtras
      ? supabase
          .from("artworks")
          .select("id, url, thumb_url, title, year, edition, price_cents, price_currency, is_poa, hide_price, profile:profiles!profile_id!inner(id, username, full_name)")
          .eq("profile.is_minor", false)
          .eq("is_available", true)
          .eq("hide_available", false)
          .not("url", "is", null)
          .order("created_at", { ascending: false })
          // Over-fetch, then keep only sellers who can be paid, then take 6.
          .limit(30)
          .then(async ({ data }) => {
            const rows = (data ?? []) as unknown as PinWorkRow[];
            const sellable = await getSellableSellerIds(rows.map((w) => w.profile?.id ?? ""));
            return rows.filter((w) => w.profile && sellable.has(w.profile.id)).slice(0, 6);
          })
          .then((data) =>
            data.map((w) => ({
              kind: "work" as const,
              id: w.id,
              url: w.url,
              thumb_url: w.thumb_url ?? null,
              title: w.title,
              year: w.year,
              edition: w.edition ?? null,
              price_cents: w.price_cents,
              price_currency: w.price_currency,
              is_poa: w.is_poa,
              hide_price: w.hide_price,
              artist_name: w.profile?.full_name ?? w.profile?.username ?? null,
              artist_username: w.profile?.username ?? null,
            }))
          )
      : Promise.resolve([]);

  // Available works for the "works" tab — shared query, also starts pre-auth.
  const worksPromise = activeTab === "works"
    ? getAvailableWorksForGrid({ medium, sort: sort as WorksSort })
    : Promise.resolve(null);

  // ── Resolve auth (started above, concurrent with the public queries) ──
  const { user } = await authPromise;
  // Only the fields the popup’s town search reads cross to the client.
  const joinCities: JoinCity[] = user
    ? []
    : (await citiesPromise).map((c) => ({
        id: c.id,
        name: c.name,
        name_maori: c.name_maori,
        aliases: c.aliases,
        is_major: c.is_major,
        region_id: c.region_id,
        region: c.region ? { id: c.region.id, name: c.region.name } : null,
      }));
  const profile = user ? await getProfileById(user.id) : null;
  const isAdmin = profile?.role === "admin" || profile?.role === "owner";

  const worksLayoutPromise = activeTab === "works"
    ? (isAdmin && user
        ? supabase
            .from("profiles")
            .select("works_row_height, works_h_gap, works_v_gap, works_last_row_align")
            .eq("id", user.id)
            .single()
            .then((r) => r.data)
        : supabase
            .from("profiles")
            .select("works_row_height, works_h_gap, works_v_gap, works_last_row_align")
            .in("role", ["admin", "owner"])
            .limit(1)
            .single()
            .then((r) => r.data))
    : Promise.resolve(null);

  // For subscribed/following feed, fetch the relevant artist IDs (in parallel with other queries)
  const subscribedArtistIdsPromise =
    activeTab === "feed" && feedAudience === "subscribed" && user
      ? supabase
          .from("support_subscriptions")
          .select("recipient_id")
          .eq("supporter_id", user.id)
          .in("status", ["active", "one_off_paid"])
          .then(({ data }) =>
            (data ?? []).map((s: { recipient_id: string }) => s.recipient_id).filter(Boolean)
          )
      : activeTab === "feed" && feedAudience === "following" && user
        ? supabase
            .from("follows")
            .select("following_id")
            .eq("follower_id", user.id)
            .then(({ data }) =>
              (data ?? []).map((f: { following_id: string }) => f.following_id).filter(Boolean)
            )
        : Promise.resolve(undefined as string[] | undefined);

  const [userProjects, worksResult, worksLayoutData, subscribedArtistIds, explorePins] =
    await Promise.all([
      profile ? getArtistProjects(profile.id) : Promise.resolve([]),
      worksPromise,
      worksLayoutPromise,
      subscribedArtistIdsPromise,
      explorePinsPromise,
    ]);

  // Resolve feed updates — "everyone" was already in flight; "subscribed" needs the artist IDs first
  const feedUpdates =
    everyoneFeedPromise !== null
      ? await everyoneFeedPromise
      : activeTab === "feed" && feedAudience !== "everyone"
        // following/subscribed are signed-in-only audiences — no admin_hidden filter
        ? await getLatestUpdates(INITIAL_COUNT, 0, subscribedArtistIds, !!user, feedFilters)
        : [];

  // ── Sidebar (227): regions for the filters, This week near the viewer, the
  // noticeboard region first, and the viewer's private save totals.
  const viewerRegionId = profile?.region_id ?? null;
  const [regions, upcomingEvents, closingCount, saveRows] = activeTab === "feed"
    ? await Promise.all([
        getRegions(),
        getUpcomingEvents(viewerRegionId),
        getClosingThisWeekCount(),
        user
          ? supabase.rpc("board_save_counts").then(({ data }) => (data ?? []) as { item_type: string; item_id: string; saves: number }[])
          : Promise.resolve([]),
      ])
    : [[], [], 0, []];
  const regionOptions = regions.map((r) => ({ id: r.id, name: r.name }));
  const viewerRegionName = regions.find((r) => r.id === viewerRegionId)?.name ?? null;
  const saveCounts = Object.fromEntries(
    saveRows.filter((r) => r.item_type === "update").map((r) => [r.item_id, Number(r.saves)]),
  );
  // Anyone can add an event. People with a profile post it as a studio update;
  // everyone else is asked to join or leave a tip.
  const addEventModal = (label: string, className: string) =>
    profile && !profile.is_minor ? (
      <CreateUpdateModal
        profileId={profile.id}
        label={label}
        className={className}
        projects={userProjects.map((p) => ({ id: p.id, title: p.title }))}
        regions={regionOptions}
        defaultRegionId={viewerRegionId}
        canPostEvent
        startWithEvent
      />
    ) : (
      <AddEventPrompt label={label} className={className} cities={joinCities} canJoin={!user} />
    );
  const eventsBlock = (
    <EventsBlock
      events={upcomingEvents}
      regionName={viewerRegionName}
      addEvent={addEventModal("Add event","text-[11px] text-[color:var(--fg-muted)] transition-colors hover:text-foreground")}
      addFirstEvent={addEventModal("Add event","btn btn-outline btn-sm")}
    />
  );
  const closingBlock = <ClosingBlock closingCount={closingCount} />;

  const hasMore = activeTab === "feed" && feedUpdates.length === INITIAL_COUNT;
  const artworks = worksResult?.artworks ?? [];
  const mediumOptions = worksResult?.mediumOptions ?? [];

  // Same underline tabs as /opportunities: sans, black 2px underline.
  const tabCls = (active: boolean) =>
    `relative flex h-12 shrink-0 items-center whitespace-nowrap text-[14px] font-medium tracking-[-0.01em] transition-colors ${
      active
        ? "text-foreground after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-foreground"
        : "text-[color:var(--fg-muted)] hover:text-foreground"
    }`;

  // Explore is just these two surfaces — updates and work for sale. Artists,
  // Opportunities and Articles already have their own primary nav entries;
  // listing them again here was what forced this row to scroll on mobile.
  const filterTabs: { label: string; href: string; active: boolean }[] = [
    { label: "Studio updates", href: "/feed", active: activeTab === "feed" },
    { label: "For sale", href: "/works", active: activeTab === "works" },
    { label: "Events", href: "/events", active: false },
  ];

  return (
    <div>
      {/* ── Gallery has its own header: it is a primary destination now ── */}
      {activeTab === "works" && (
        <div className="mx-auto max-w-[1600px] px-4 pb-[22px] pt-8 sm:px-6 sm:pt-9 lg:px-12">
          <h1 className="text-[40px] font-normal leading-[44px] tracking-[-0.025em] sm:text-[56px] sm:leading-[60px]">Gallery</h1>
          <p className="mt-2.5 max-w-[640px] text-[16px] leading-[25px] text-[color:var(--ink2)]">
            Original work, bought from the artist who made it.
          </p>
        </div>
      )}
      {/* ── Page header + filter tabs ── */}
      <div className={activeTab === "works" ? "hidden" : "border-b border-border"}>
        <div className="mx-auto max-w-[1600px] px-4 pt-7 sm:px-6 sm:pt-8 lg:px-12">
          <h1 className="text-[36px] font-normal leading-[42px] tracking-[-0.025em] sm:text-[44px] sm:leading-[50px]">Explore</h1>
          <p className="mt-2 max-w-[600px] text-[16px] leading-[25px] text-[color:var(--ink2)]">
            Studio updates and new work from artists in Aotearoa and beyond.
          </p>
          <div className="mt-4 flex items-stretch gap-6 overflow-x-auto scrollbar-hide">
            {filterTabs.map((t) => (
              <TrackedNavLink
                key={t.label}
                href={t.href}
                event="explore_tab_click"
                props={{ tab: t.href.includes("works") ? "for_sale" : t.href.includes("events") ? "events" : "studio_updates" }}
                className={tabCls(t.active)}
              >
                {t.label}
              </TrackedNavLink>
            ))}
            {/* Signed-out: the way in sits at the end of the tab row, never
                inside the masonry. Opens the join popup in place. */}
            {!user && (
              <div className="ml-auto flex shrink-0 items-center gap-4 self-center">
                <p className="hidden text-[14px] text-[color:var(--ink3)] md:block">
                  Follow artists and back the ones you believe in.
                </p>
                <JoinButton
                  cities={joinCities}
                  source="explore_tabs"
                  className="btn btn-primary shrink-0"
                >
                  Join free
                </JoinButton>
              </div>
            )}
          </div>
        </div>
      </div>

      {activeTab === "feed" ? (
        /* Feed surface — figure-ground: pins sit on #EFEEEC */
        <div className="min-h-screen bg-feed-bg">
          {/* Sidebar + feed, like Funding: a 240px column of tools, then the
              masonry. Below lg the sidebar folds into a Filters button and
              its two blocks become tiles in the feed. */}
          <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start lg:gap-7 lg:px-12 lg:py-5">
            <Suspense>
              <ExploreSidebar
                isLoggedIn={!!user}
                regions={regionOptions}
                postButton={
                  profile ? (
                    <CreateUpdateModal
                      profileId={profile.id}
                      label="New update +"
                      className="btn btn-primary"
                      projects={userProjects.map((p) => ({ id: p.id, title: p.title }))}
                      regions={regionOptions}
                      defaultRegionId={viewerRegionId}
                      canPostEvent={!profile.is_minor}
                    />
                  ) : undefined
                }
              >
                {eventsBlock}
                {closingBlock}
                {isAdmin && (
                  <Link href="/studio/feed" className="block text-xs text-[color:var(--fg-muted)] transition-colors hover:text-foreground">
                    Manage feed
                  </Link>
                )}
              </ExploreSidebar>
            </Suspense>
            <InfiniteFeed
              initialUpdates={feedUpdates}
              initialHasMore={hasMore}
              extraPins={explorePins}
              audience={feedAudience}
              isLoggedIn={!!user}
              currentUserId={user?.id}
              isAdmin={isAdmin}
              basePath="/feed"
              variant="v2"
              withRail
              filterQuery={filterQuery}
              saveCounts={saveCounts}
              inlineTiles={[
                { at: 1, node: eventsBlock },
                { at: 6, node: closingBlock },
              ]}
            />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-[1600px] px-4 pb-20 sm:px-6 lg:px-12">
          {/* Works controls band: count on left, controls + layout switcher on right */}
          <div className="-mx-4 flex flex-wrap items-center justify-between gap-4 border-y border-border px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-12 lg:px-12">
            <p className="text-[13px] text-[color:var(--ink3)]">
              {artworks.length} work{artworks.length !== 1 ? "s" : ""} available
            </p>
            <Suspense>
              <WorksControls
                mediumOptions={mediumOptions}
                currentSort={sort}
                currentMedium={medium}
                currentLayout={worksLayout}
                basePath="/works"
              />
            </Suspense>
          </div>
          <div className="pt-7">
          <Suspense>
            <WorksJustifiedGrid
              artworks={artworks}
              isAdmin={isAdmin}
              initialRowH={worksLayoutData?.works_row_height ?? undefined}
              initialHGap={worksLayoutData?.works_h_gap ?? undefined}
              initialVGap={worksLayoutData?.works_v_gap ?? undefined}
              initialLastRowAlign={(worksLayoutData?.works_last_row_align as "left" | "center" | "right") ?? undefined}
              layout={worksLayout}
            />
          </Suspense>
          </div>
          {/* Why buy here — three plain facts */}
          <div className="mt-14 grid grid-cols-1 gap-6 border-t border-foreground pt-[18px] sm:grid-cols-3 sm:gap-10">
            <div>
              <div className="font-medium">Bought from the artist</div>
              <p className="mt-1 text-[14px] leading-[21px] text-[color:var(--ink3)]">90% goes to the artist. Checkout by Stripe.</p>
            </div>
            <div>
              <div className="font-medium">A record that travels</div>
              <p className="mt-1 text-[14px] leading-[21px] text-[color:var(--ink3)]">Certificate and provenance included.</p>
            </div>
            <div>
              <div className="font-medium">Ask first if you like</div>
              <p className="mt-1 text-[14px] leading-[21px] text-[color:var(--ink3)]">Message the artist or make an offer.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
