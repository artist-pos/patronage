"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OPP_TYPES, TYPE_LABELS, DISCIPLINES, COUNTRIES, CAREER_STAGE_TAGS } from "@/lib/opportunity-constants";
import { OPP_SORTS, OPP_SORT_LABELS, type OppSort } from "@/lib/opportunity-sort";

/** A labelled group in the sidebar (R11 board: plain label, no card). */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[13px] text-ink3">{title}</h2>
      {children}
    </section>
  );
}

/** A select with its label set inside the box, as on the board. */
function LabelledSelect({
  label,
  value,
  onChange,
  allLabel,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  allLabel: string;
  options: readonly string[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-auto data-[size=default]:h-auto w-full flex-col items-start gap-0 rounded-none border-border-mid bg-white px-2.5 py-1.5 text-left shadow-none [&>svg]:absolute [&>svg]:right-2.5 [&>svg]:top-1/2 [&>svg]:-translate-y-1/2 relative">
        <span className="text-[11px] leading-[14px] text-ink3">{label}</span>
        <span className="text-[14px] leading-5 text-foreground"><SelectValue /></span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o} value={o}>{o}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function OpportunityFilters({ typeCounts, totalCount, sortOnly = false }: { typeCounts?: Record<string, number>; totalCount?: number; sortOnly?: boolean } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentType = searchParams.get("type");
  const currentCountry = searchParams.get("country");
  const currentDiscipline = searchParams.get("discipline");
  const currentCareerStage = searchParams.get("careerStage");
  const currentFreeEntry = searchParams.get("freeEntry") === "1";
  const currentSort = (searchParams.get("sort") as OppSort | null) ?? "deadline";

  const activeCount = [currentType, currentCountry, currentDiscipline, currentCareerStage]
    .filter(Boolean).length + (currentFreeEntry ? 1 : 0);

  const updateParam = useCallback(
    (key: string, value: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value !== "all") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  function toggleType(type: string) {
    updateParam("type", currentType === type ? null : type);
  }

  function clearAll() {
    router.push(pathname);
  }

  // Body scroll lock while the mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const typeRowCls = (active: boolean) =>
    `flex w-full min-h-[34px] items-center justify-between border-l-2 px-2.5 text-left text-[14px] transition-colors ${
      active
        ? "border-foreground bg-white text-foreground"
        : "border-transparent text-ink2 hover:bg-white hover:text-foreground"
    }`;
  const count = (n: number | undefined) =>
    typeof n === "number" ? <span className="text-[12px] tabular-nums text-[color:var(--fg-subtle)]">{n}</span> : null;

  const sortSelect = (
    <Select value={currentSort} onValueChange={(v) => updateParam("sort", v === "deadline" ? null : v)}>
      <SelectTrigger aria-label="Sort" className="h-9 w-full rounded-none border-border-mid bg-white text-[14px] shadow-none">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {OPP_SORTS.map((s) => (
          <SelectItem key={s} value={s}>{OPP_SORT_LABELS[s]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const panel = (inDrawer: boolean) => (
    <div className="space-y-6">
      {/* On desktop the sort sits above the results; the drawer carries it here. */}
      {inDrawer && <Group title="Sort">{sortSelect}</Group>}

      <Group title="Type">
        <div className="flex flex-col">
          <button type="button" onClick={() => updateParam("type", null)} className={typeRowCls(!currentType)} aria-pressed={!currentType}>
            All {count(totalCount)}
          </button>
          {OPP_TYPES.map((t) => (
            <button key={t} type="button" onClick={() => toggleType(t)} className={typeRowCls(currentType === t)} aria-pressed={currentType === t}>
              {TYPE_LABELS[t] ?? t} {count(typeCounts?.[t] ?? 0)}
            </button>
          ))}
        </div>
      </Group>

      <div className="border-t border-border pt-5">
        <Group title="Narrow down">
          <div className="space-y-2">
            <LabelledSelect label="Country" value={currentCountry ?? "all"} onChange={(v) => updateParam("country", v)} allLabel="All countries" options={COUNTRIES} />
            <LabelledSelect label="Discipline" value={currentDiscipline ?? "all"} onChange={(v) => updateParam("discipline", v)} allLabel="All disciplines" options={DISCIPLINES} />
            <LabelledSelect label="Career stage" value={currentCareerStage ?? "all"} onChange={(v) => updateParam("careerStage", v)} allLabel="All career stages" options={CAREER_STAGE_TAGS} />
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-[14px] text-foreground">
              <input
                type="checkbox"
                checked={currentFreeEntry}
                onChange={() => updateParam("freeEntry", currentFreeEntry ? null : "1")}
                className="h-4 w-4 appearance-none border border-border-mid bg-white checked:border-foreground checked:bg-foreground checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><path d=%22M4 8.5l2.5 2.5L12 5.5%22 fill=%22none%22 stroke=%22white%22 stroke-width=%221.8%22/></svg>')]"
              />
              No entry fee
            </label>
          </div>
        </Group>
      </div>

      {activeCount > 0 && (
        <button
          type="button"
          onClick={clearAll}
          className="text-[13px] text-ink3 underline decoration-[color:var(--border-mid)] underline-offset-4 transition-colors hover:text-foreground"
        >
          Clear all filters
        </button>
      )}
    </div>
  );
  if (sortOnly) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="text-[13px] text-ink3">Sort</span>
        <div className="w-[190px]">{sortSelect}</div>
      </div>
    );
  }

  return (
    <>
      {/* Permanent sidebar from lg up */}
      <div className="hidden lg:block">{panel(false)}</div>

      {/* Trigger + slide-over below lg */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex h-9 items-center gap-2 border border-border-mid bg-white px-3 text-[14px] text-foreground transition-colors hover:border-foreground"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filters &amp; sort
          {activeCount > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center bg-foreground px-1 text-xs text-white">
              {activeCount}
            </span>
          )}
        </button>

        {/* Portalled to <body>: the page's sticky control bar uses backdrop-blur,
            which makes it the containing block for fixed children, so rendered
            in place the drawer was trapped inside the bar, under the results. */}
        {mobileOpen && createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/40"
            onClick={() => setMobileOpen(false)}
          >
            <div
              className="absolute inset-y-0 left-0 w-[86%] max-w-sm overflow-y-auto border-r border-border bg-background p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-6 flex items-center justify-between">
                <p className="text-lg">Filters &amp; sort</p>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close"
                  className="p-2.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {panel(true)}
            </div>
          </div>,
          document.body
        )}
      </div>
    </>
  );
}
