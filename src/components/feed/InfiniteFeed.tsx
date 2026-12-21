"use client";

import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FeedCard } from "@/components/feed/FeedCard";
import { renderExplorePin, type ExplorePin } from "@/components/feed/ExplorePinCards";
import { getMyAppreciations } from "@/actions/appreciations";
import type { ProjectUpdateWithArtist } from "@/types/database";

/* Only used to decide whether "All updates loaded." is worth showing — the
   server owns the real page size. */
const PAGE_SIZE = 10;

/* Eager-load the first row of the *widest* layout (xl = 5 columns). This is
   decided during SSR, where the column count isn't known yet — so it has to
   cover the widest case or the right-hand columns get nothing. At `i < 4` the
   fifth column's top tile was always lazy, which is why the right of the feed
   visibly filled in last on desktop. Narrower layouts eager a little more than
   one row, which is a few thumbnails — cheap next to a blank column. */
const EAGER_COUNT = 5;

type FeedAudience = "everyone" | "following" | "subscribed";

/* One entry per breakpoint, widest last. With Explore's sidebar (from lg up),
   four columns at xl and three at lg keep tiles the same width the old five
   and four columns had without it. `only` shows a layout at its own widths. */
const LAYOUTS = [
  { min: 0, cols: 2, railCols: 2, rail: false, only: "sm:hidden" },
  { min: 640, cols: 3, railCols: 3, rail: false, only: "hidden sm:block lg:hidden" },
  { min: 1024, cols: 4, railCols: 3, rail: true, only: "hidden lg:block xl:hidden" },
  { min: 1280, cols: 5, railCols: 4, rail: true, only: "hidden xl:block" },
];

function subscribeToResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}
const currentLayout = () => LAYOUTS.findLastIndex((l) => window.innerWidth >= l.min);

/* The server can't know the width, so it sends every layout and CSS shows the
   right one from the first paint. Hydration matches that markup, then the
   layouts for other widths are dropped. The visible one is keyed and stays put:
   its cards mount once and no image fetch is cancelled. Null means "all". */
function useLayout(): number | null {
  return useSyncExternalStore<number | null>(subscribeToResize, currentLayout, () => null);
}

interface Props {
  initialUpdates: ProjectUpdateWithArtist[];
  initialHasMore: boolean;
  /** v2 Explore — available-work pins interleaved with updates */
  extraPins?: ExplorePin[];
  /** Full-width band (e.g. closing-soon opportunities) inserted after `bandAfter` items */
  band?: React.ReactNode;
  /** How many masonry items render before the band. Default 8. */
  bandAfter?: number;
  audience?: FeedAudience;
  isLoggedIn?: boolean;
  rightSlot?: React.ReactNode;
  /** signed-in user id — enables inline edit pencil on their own posts */
  currentUserId?: string;
  /** admins/owners can edit any post */
  isAdmin?: boolean;
  /** Page the audience filter navigates on. Default "/feed". */
  basePath?: string;
  /** "v2": sentence-case sans filter tabs ("All · Following · Supporting"),
   *  matching the underline tabs on the v2 browse pages. */
  variant?: "default" | "v2";
  /** Explore's sidebar holds the audience switch and filters (227): no toolbar here. */
  withRail?: boolean;
  /** Sidebar filters, passed on to /api/feed so later pages match page one. */
  filterQuery?: string;
  /** Sidebar blocks shown as feed tiles when the sidebar is hidden (below lg). */
  inlineTiles?: { at: number; node: React.ReactNode }[];
  /** The viewer's private save totals on their own updates, by update id. */
  saveCounts?: Record<string, number>;
}

export function InfiniteFeed({
  initialUpdates,
  initialHasMore,
  extraPins = [],
  band,
  bandAfter = 8,
  audience = "everyone",
  isLoggedIn = false,
  rightSlot,
  currentUserId,
  isAdmin = false,
  basePath = "/feed",
  variant = "default",
  withRail = false,
  filterQuery = "",
  inlineTiles = [],
  saveCounts = {},
}: Props) {
  const [updates, setUpdates] = useState<ProjectUpdateWithArtist[]>(initialUpdates);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const layout = useLayout();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(initialUpdates.length);
  const router = useRouter();
  const params = useSearchParams();

  // The viewer's own appreciations (225), fetched for whatever has loaded.
  const [appreciated, setAppreciated] = useState<Set<string>>(new Set());
  const checkedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!currentUserId) return;
    const unchecked = updates.map((u) => u.id).filter((id) => !checkedRef.current.has(id));
    if (unchecked.length === 0) return;
    unchecked.forEach((id) => checkedRef.current.add(id));
    getMyAppreciations(unchecked).then((ids) => {
      if (ids.length) setAppreciated((prev) => new Set([...prev, ...ids]));
    }).catch(() => {});
  }, [updates, currentUserId]);

  // Reset when initial updates change (audience switch causes page re-render)
  useEffect(() => {
    setUpdates(initialUpdates);
    setHasMore(initialHasMore);
    offsetRef.current = initialUpdates.length;
  }, [initialUpdates, initialHasMore]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/feed?offset=${offsetRef.current}&audience=${audience}${filterQuery ? `&${filterQuery}` : ""}`
      );
      if (!res.ok) throw new Error("Failed to fetch");
      const { updates: next, hasMore: more } = await res.json();
      setUpdates((prev) => [...prev, ...next]);
      setHasMore(more);
      offsetRef.current += next.length;
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, audience, filterQuery]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    // /api/feed costs ~300ms warm and ~1s cold. At 400px of lead time the
    // request only started once the last row was already on screen, so the
    // bottom of the feed sat empty for the whole round-trip. ~1.5 viewports of
    // margin starts the fetch while there's still content to scroll through.
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) loadMore(); },
      { rootMargin: "1200px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore]);

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    next.set("tab", "feed");
    if (value) next.set(key, value); else next.delete(key);
    router.push(`${basePath}?${next.toString()}`, { scroll: false });
  }

  const isEmpty = updates.length === 0 && extraPins.length === 0;

  // Interleave: every fourth update is followed by a work pin so art for sale
  // threads through the masonry without dominating it. Leftover pins only
  // render when there are no updates at all — never dumped below the feed.
  const buildItems = (railVisible: boolean) => {
    const items: React.ReactNode[] = [];
    const extras = [...extraPins];
    // Eagerness follows position in the masonry, not position in `updates`.
    // Every fourth slot is a work pin, so counting updates put the fifth
    // column's top tile past the cutoff and left it lazy on every load.
    const eager = () => items.length < EAGER_COUNT;
    updates.forEach((u, i) => {
      items.push(
        <FeedCard
          key={u.id}
          u={u}
          priority={eager()}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          appreciated={appreciated.has(u.id)}
          saves={saveCounts[u.id]}
        />
      );
      if ((i + 1) % 4 === 0 && extras.length > 0) {
        const priority = eager();
        items.push(
          <div key={`x-${extras.length}`} className="mb-2">
            {renderExplorePin(extras.shift()!, priority)}
          </div>
        );
      }
    });
    if (updates.length === 0) {
      extras.forEach((p, i) => items.push(<div key={`r-${i}`} className="mb-2">{renderExplorePin(p)}</div>));
    }
    // Without the sidebar, its blocks (This week, the noticeboard) join the
    // feed as tiles near the top, where people see them in the normal scroll.
    if (withRail && !railVisible) {
      [...inlineTiles]
        .sort((a, b) => b.at - a.at)
        .forEach((t, i) => items.splice(Math.min(t.at, items.length), 0, <div key={`tile-${i}`} className="mb-2">{t.node}</div>));
    }
    return items;
  };

  const renderColumns = (segment: React.ReactNode[], colCount: number) => (
    <div className="flex gap-2 items-start">
      {Array.from({ length: colCount }, (_, col) => (
        <div key={col} className="flex flex-col gap-2 flex-1 min-w-0">
          {segment.filter((_, i) => i % colCount === col)}
        </div>
      ))}
    </div>
  );

  const renderLayout = (l: (typeof LAYOUTS)[number]) => {
    const items = buildItems(l.rail);
    const cols = withRail ? l.railCols : l.cols;
    // Split around the full-width band (if provided)
    const seg2 = band ? items.slice(bandAfter) : [];
    return (
      <div key={l.min} className={l.only}>
        <div className="space-y-6">
          {renderColumns(band ? items.slice(0, bandAfter) : items, cols)}
          {band}
          {seg2.length > 0 && renderColumns(seg2, cols)}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar — Explore's sidebar carries these when withRail */}
      <div className={`flex items-center justify-between gap-4 flex-wrap ${withRail ? "hidden" : ""}`}>
        {/* Audience filter — logged-in only (a lone "all" button is noise) */}
        <div className={`flex items-stretch ${isLoggedIn ? "" : "hidden"}`}>
          {(variant === "v2"
            ? ([
                ["everyone", "All"],
                ...(isLoggedIn ? ([["following", "Following"]] as const) : []),
              ] as [FeedAudience, string][])
            : ([
                ["everyone", "all"],
                ...(isLoggedIn ? ([["following", "following"]] as const) : []),
              ] as [FeedAudience, string][])
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => updateParam("audience", value)}
              className={
                variant === "v2"
                  ? `mr-5 h-9 border-b-2 text-[14px] font-medium transition-colors ${
                      audience === value
                        ? "border-foreground text-foreground"
                        : "border-transparent text-[color:var(--fg-muted)] hover:text-foreground"
                    }`
                  : `h-9 border-b-2 px-3.5 text-xs lowercase transition-colors ${
                      audience === value
                        ? "border-brand text-brand"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`
              }
            >
              {label}
            </button>
          ))}
        </div>

        {/* Right slot (e.g. New update button) */}
        {rightSlot && (
          <div className="flex items-center">
            {rightSlot}
          </div>
        )}
      </div>

      {isEmpty && (
        <p className="text-sm text-muted-foreground">
          {filterQuery
            ? "No updates match these filters. Try fewer, or clear them."
            : audience === "following" || audience === "subscribed"
              ? "No updates yet from artists you follow or support."
              : "Nothing here yet. Studio updates are for works in progress, process shots, thoughts, whatever you're working on right now."}
        </p>
      )}

      {!isEmpty && (
        /* Round-robin column distribution — items fill left-to-right then down,
           matching reading order. CSS `columns` fills top-to-bottom per column
           which reverses this, so we manually assign items to columns instead.
           A full-width band (opportunities) splits the masonry in two. */
        <div>{LAYOUTS.filter((_, i) => layout === null || i === layout).map(renderLayout)}</div>
      )}

      {/* Sentinel — triggers next load when scrolled into view */}
      <div ref={sentinelRef} className="h-px" />

      {loading && (
        <p className="text-xs text-muted-foreground text-center py-4">Loading…</p>
      )}
      {!hasMore && updates.length > PAGE_SIZE && (
        <p className="text-xs text-muted-foreground text-center py-4">All updates loaded.</p>
      )}
    </div>
  );
}
