"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { track } from "@vercel/analytics";
import { trackEvent } from "@/lib/analytics";
import { ChevronDown } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CountryEnum, CareerStageEnum, DisciplineEnum } from "@/types/database";
import { DISCIPLINE_OPTIONS } from "@/lib/disciplines";

const COUNTRIES: CountryEnum[] = ["NZ", "AUS", "Global"];
const STAGES: CareerStageEnum[] = ["Emerging", "Mid-Career", "Established", "Open"];

export function ArtistFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const currentCountry = searchParams.get("country") as CountryEnum | null;
  const currentStage = searchParams.get("stage") as CareerStageEnum | null;
  const currentDiscipline = searchParams.get("discipline") as DisciplineEnum | null;
  const commissionsOnly = searchParams.get("commissions") === "1";
  const hasActiveSecondaryFilters = !!(currentCountry || currentStage || commissionsOnly);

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

  function toggleDiscipline(discipline: DisciplineEnum) {
    if (currentDiscipline !== discipline) {
      track("filter_discipline", { discipline });
      trackEvent("discipline_filter", { discipline });
    }
    updateParam("discipline", currentDiscipline === discipline ? null : discipline);
  }

  // Discipline tabs (R11 board): 15px sans, ink underline, wrap instead of
  // scrolling sideways.
  const tabCls = (active: boolean) =>
    `-mb-px flex h-11 items-center whitespace-nowrap border-b-2 text-[14px] transition-colors sm:text-[15px] ${
      active
        ? "border-brand font-medium text-brand"
        : "border-transparent text-[#57534E] hover:text-foreground"
    }`;

  // A select whose label sits inside the box: "Country  Any ▾".
  const inlineTrigger =
    "h-9 w-auto gap-2 rounded-none border-border-mid bg-white px-3 text-[14px] shadow-none [&_[data-slot=select-value]]:text-foreground";

  return (
    <div>
      <nav aria-label="Disciplines" className="scrollbar-hide -mx-4 flex gap-x-5 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:flex-wrap sm:gap-x-[22px] sm:overflow-visible sm:px-0">
        <button type="button" onClick={() => updateParam("discipline", null)} className={tabCls(!currentDiscipline)} aria-pressed={!currentDiscipline}>
          All
        </button>
        {DISCIPLINE_OPTIONS.map(({ value, label }) => (
          <button key={value} type="button" onClick={() => toggleDiscipline(value)} className={tabCls(currentDiscipline === value)} aria-pressed={currentDiscipline === value}>
            {label}
          </button>
        ))}
      </nav>

      {/* Mobile filter toggle */}
      <button
        type="button"
        className="flex items-center gap-1.5 py-3 text-[14px] text-ink2 sm:hidden"
        onClick={() => setFiltersOpen((o) => !o)}
        aria-expanded={filtersOpen}
      >
        Filters
        {hasActiveSecondaryFilters && <span className="h-1.5 w-1.5 bg-foreground" />}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
      </button>

      {/* Secondary filters — always visible on desktop, toggle on mobile */}
      <div className={`${filtersOpen ? "flex" : "hidden sm:flex"} flex-wrap items-center gap-2 py-3.5`}>
        <Select value={currentCountry ?? "all"} onValueChange={(v) => updateParam("country", v)}>
          <SelectTrigger aria-label="Country" className={inlineTrigger}>
            <span className="text-ink3">Country</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {COUNTRIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={currentStage ?? "all"} onValueChange={(v) => updateParam("stage", v)}>
          <SelectTrigger aria-label="Career stage" className={inlineTrigger}>
            <span className="text-ink3">Career stage</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any</SelectItem>
            {STAGES.map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Commission availability — emerald is the artist's live status */}
        <button
          type="button"
          onClick={() => updateParam("commissions", commissionsOnly ? null : "1")}
          aria-pressed={commissionsOnly}
          className={`flex h-9 items-center gap-2 border px-3 text-[14px] transition-colors ${
            commissionsOnly
              ? "border-brand bg-[color:var(--brand-sub)] text-brand"
              : "border-border-mid bg-white text-foreground hover:border-foreground"
          }`}
        >
          <span className={`h-1.5 w-1.5 ${commissionsOnly ? "bg-brand" : "bg-[color:var(--border-mid)]"}`} />
          Open for commissions
        </button>
      </div>
    </div>
  );
}