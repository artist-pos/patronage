"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  WorksManager,
  type WorkItem,
  type SeriesRow,
  type WorksFilter,
} from "@/components/dashboard/WorksTable";

interface Props {
  /** Portfolio (every work) or For sale (listed and sold), as on the R11 Studio board. */
  mode: "portfolio" | "sale";
  initialView: "list" | "grid" | "table";
  initialFilter: WorksFilter;
  profileComplete: boolean;
  missingFields: { key: string; label: string; href: string }[];
  works: WorkItem[];
  featuredCount: number;
  engagementMap: Record<string, { view: number; play: number; saves?: number }>;
  pendingConfirmationCount: number;
  seriesList: Array<{ id: string; title: string; slug: string; hero_image_url: string | null; artworkCount: number; is_featured: boolean; position: number }>;
  stripeConnectEnabled: boolean;
}

const MAX_FEATURED = 8;

export function WorksTabsClient({
  mode, initialView, initialFilter, profileComplete, missingFields,
  works, featuredCount: initialFeatured, engagementMap, pendingConfirmationCount, seriesList, stripeConnectEnabled,
}: Props) {
  const [filter, setFilter] = useState<WorksFilter>(initialFilter);
  const [view, setView] = useState<"list" | "grid" | "table">(initialView);
  const [featured, setFeatured] = useState(initialFeatured + seriesList.filter((s) => s.is_featured).length);
  const [pick, setPick] = useState(false);
  const onFeaturedCount = useCallback((n: number) => setFeatured(n), []);

  const seriesItems: SeriesRow[] = seriesList.map((s) => ({
    _kind: "series" as const,
    id: s.id,
    title: s.title,
    hero_image_url: s.hero_image_url,
    artworkCount: s.artworkCount,
    is_featured: s.is_featured,
    position: s.position,
  }));

  const base = mode === "sale" ? "/studio/for-sale" : "/studio/works";
  function syncUrl(f: WorksFilter, v: string) {
    const q = mode === "sale" ? (f === "sold" ? "?tab=sold" : "") : `?wf=${f}&view=${v}`;
    window.history.replaceState(null, "", `${base}${q}`);
  }
  function changeFilter(f: WorksFilter) { setFilter(f); syncUrl(f, view); }
  function changeView(v: "list" | "grid") { setView(v); syncUrl(filter, v); }

  const tabs: { key: WorksFilter; label: string }[] =
    mode === "sale"
      ? [{ key: "for-sale", label: "Listed" }, { key: "sold", label: "Sold" }]
      : [
          { key: "all", label: "All work" },
          { key: "featured", label: `Featured on profile · ${featured} of ${MAX_FEATURED}` },
          { key: "series", label: "Series and folios" },
          { key: "hidden", label: "Hidden from archive" },
        ];

  const unlisted = works.filter((w) => w.status === "archival");
  const hasForSale = works.some((w) => w.status === "for-sale");

  const amber = "border-l-2 border-[#a45a06] bg-[#FBF4EA] px-4 py-3 text-[14px] leading-5";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="text-[13px] text-[color:var(--ink3)]">{mode === "sale" ? "Selling" : "Studio"}</p>
          <h2 className="mt-1 text-[28px] font-normal leading-[34px] tracking-[-0.01em] sm:text-[32px] sm:leading-[38px]">
            {mode === "sale" ? "For sale" : "Portfolio"}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === "sale" ? (
            <>
              <Link href="/studio/works/new?mode=sale" className="btn btn-outline">Log a sale</Link>
              <button type="button" onClick={() => setPick((p) => !p)} aria-expanded={pick} className="btn btn-primary">
                List a work from your portfolio
              </button>
            </>
          ) : (
            <>
              <Link href="/studio/series/new" className="btn btn-outline">New series or folio</Link>
              <Link href="/studio/works/new" className="btn btn-primary">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M8 3v10M3 8h10" /></svg>
                Add a work
              </Link>
            </>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {pendingConfirmationCount > 0 && (
          <div className={`${amber} flex items-center justify-between gap-4`}>
            <span><b className="font-medium">{pendingConfirmationCount}</b> work{pendingConfirmationCount !== 1 ? "s" : ""} need attribution confirmation.</span>
            <Link href="/studio/pending-confirmations" className="shrink-0 border-b border-current">Review</Link>
          </div>
        )}

        {mode === "sale" && !stripeConnectEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-[#C9C4BE] px-5 py-4 text-[14px] leading-[21px]">
            <span>Connect Stripe to list works for sale.</span>
            <Link href="/studio/connect" className="btn btn-outline">Connect payouts</Link>
          </div>
        )}

        {mode === "sale" && hasForSale && !profileComplete && missingFields.length > 0 && (
          <div className={amber}>
            <b className="font-medium">Your listed works aren’t publicly visible yet.</b>{" "}
            Complete your profile to show them. Add:{" "}
            {missingFields.map((f, i) => (
              <span key={f.key}>
                {i > 0 && ", "}
                <a href={f.href} className="underline underline-offset-2">{f.label}</a>
              </span>
            ))}
          </div>
        )}

        {mode === "sale" && pick && (
          <div className="border border-border bg-white px-4 py-3">
            <p className="text-[13px] text-[color:var(--ink3)]">Not listed yet</p>
            {unlisted.length === 0 ? (
              <p className="py-3 text-[14px]">Every work in your portfolio is listed or sold.</p>
            ) : (
              <div className="max-h-[320px] overflow-y-auto">
                {unlisted.map((w) => (
                  <div key={w.id} className="flex items-center gap-3 border-b border-[#EFEEEC] py-2.5 last:border-0">
                    {w.content_type === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={w.url} alt="" className="h-12 w-auto max-w-[96px] object-contain" />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center bg-[#F0EEEA] text-[10px] uppercase text-[color:var(--ink3)]">{w.content_type}</span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px]">{w.title ?? w.caption ?? "Untitled"}</span>
                      <span className="block text-[13px] text-[color:var(--ink3)]">{w.medium ? `${w.medium} · ` : ""}in your portfolio</span>
                    </span>
                    <Link href={`/studio/works/${w.id}`} className="btn btn-outline shrink-0">Set a price and list</Link>
                  </div>
                ))}
              </div>
            )}
            <p className="border-t border-[#EFEEEC] pt-2 text-[13px] text-[color:var(--ink3)]">
              Made something new? <Link href="/studio/works/new?mode=list" className="border-b border-[#A8A29E] text-foreground">Add it to your portfolio first</Link>.
            </p>
          </div>
        )}
      </div>

      <div className="mb-6 mt-3 flex items-center justify-between gap-6 border-b border-border">
        <div className="-mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => changeFilter(key)}
              className={`h-10 whitespace-nowrap border-b-2 text-[14px] ${filter === key ? "border-foreground text-foreground" : "border-transparent text-[color:var(--ink3)] hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "portfolio" && (
          <div className="mb-1.5 inline-flex shrink-0 border border-[#D6D3D1] bg-white">
            {(["grid", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => changeView(v)}
                aria-pressed={view === v}
                className={`h-[30px] px-3 text-[13px] ${view === v ? "bg-foreground text-white" : "text-[#57534E]"}`}
              >
                {v === "grid" ? "Grid" : "List"}
              </button>
            ))}
          </div>
        )}
      </div>

      {mode === "portfolio" && works.length === 0 && seriesItems.length === 0 ? (
        <div className="flex items-center justify-between gap-6 border border-dashed border-[#C9C4BE] px-5 py-4 text-[14px] leading-[21px]">
          <span>Add the first thing you’ve made. No price needed.</span>
          <Link href="/studio/works/new" className="btn btn-primary">Add a work</Link>
        </div>
      ) : (
        <WorksManager
          works={works}
          seriesItems={mode === "sale" ? [] : seriesItems}
          featuredCount={featured}
          engagementMap={engagementMap}
          filter={filter}
          view={view}
          onFeaturedCount={mode === "portfolio" ? onFeaturedCount : undefined}
        />
      )}
    </div>
  );
}
