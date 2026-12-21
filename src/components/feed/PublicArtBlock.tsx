"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { SideCard } from "@/components/feed/ExploreBlocks";
import { MiniMap } from "@/components/public-art/MiniMap";
import type { PaExploreCard } from "@/lib/public-art";

const BASE = "/public-art/new-zealand";
const ALL = "";

/** Public art across the country or in one region: a small still map, its largest places, and the way in to the rest. */
export function PublicArtBlock({ initial }: { initial: PaExploreCard }) {
  const [card, setCard] = useState(initial);
  const [picked, setPicked] = useState(ALL);
  const loaded = useRef(new Map([[ALL, initial]]));
  const latest = useRef(ALL);

  async function pick(slug: string) {
    latest.current = slug;
    setPicked(slug);
    let next = loaded.current.get(slug);
    if (!next) {
      try {
        const res = await fetch(`/api/public-art/explore?region=${encodeURIComponent(slug)}`);
        if (!res.ok) throw new Error(String(res.status));
        next = (await res.json()) as PaExploreCard;
        loaded.current.set(slug, next);
      } catch {
        // Keep the map that's showing, and put the picker back to match it.
        if (latest.current === slug) {
          latest.current = card.region?.slug ?? ALL;
          setPicked(latest.current);
        }
        return;
      }
    }
    if (latest.current === slug) setCard(next);
  }

  const { region, places } = card;
  // A region has no page of its own, so its map opens its largest place, as on the country page.
  const target = region && places[0] ? { href: `${BASE}/${places[0].slug}`, name: places[0].name } : { href: BASE, name: "New Zealand" };
  const label = initial.regions.find((r) => r.slug === picked)?.name ?? "All NZ";

  return (
    <SideCard
      title="Public art"
      meta={
        <span className="relative inline-flex min-w-0 items-center gap-1 text-[13px] text-foreground focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foreground">
          <span className="truncate">{label}</span>
          <ChevronDown className="h-3 w-3 shrink-0" aria-hidden />
          {/* 16px, so iOS doesn't zoom the page when it opens. */}
          <select value={picked} onChange={(e) => pick(e.target.value)} aria-label="Region" className="absolute -inset-y-2 inset-x-0 w-full cursor-pointer text-base opacity-0">
            <option value={ALL}>All NZ</option>
            {initial.regions.map((r) => (
              <option key={r.slug} value={r.slug}>{r.name}</option>
            ))}
          </select>
        </span>
      }
    >
      <div className="relative isolate -mx-4 h-[220px] overflow-hidden border-y border-border bg-[#F2F1EF]">
        <MiniMap area={region?.slug ?? ALL} pins={card.pins} />
        <Link href={target.href} aria-label={`Public art in ${target.name}`} className="absolute inset-0 z-[500]" />
      </div>
      <ul className="mt-2.5">
        {places.map((p) => (
          <li key={p.slug}>
            <Link href={`${BASE}/${p.slug}`} className="group flex justify-between gap-2 text-sm leading-7">
              <span className="truncate underline-offset-[3px] group-hover:underline">{p.name}</span>
              <span className="text-[13px] text-[color:var(--fg-muted)]">{p.works.toLocaleString("en-NZ")}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
        <Link href={BASE} className="text-[13px] underline underline-offset-[3px]">
          All {card.total.toLocaleString("en-NZ")} works
        </Link>
        {/* The map's licence asks for this wherever its tiles are shown. */}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="text-[11px] text-[color:var(--fg-muted)] underline-offset-[3px] hover:underline">
          © OpenStreetMap
        </a>
      </div>
    </SideCard>
  );
}
