import Link from "next/link";
import { SideCard } from "@/components/feed/ExploreBlocks";
import { MiniMap } from "@/components/public-art/MiniMap";
import type { PaExploreCard } from "@/lib/public-art";

const BASE = "/public-art/new-zealand";

/** Public art near the viewer: a small still map that opens the place's page, and the way in to the rest. */
export function PublicArtBlock({ card }: { card: PaExploreCard }) {
  return (
    <SideCard title="Public art" meta={card.place.name}>
      <div className="relative isolate -mx-4 h-[150px] overflow-hidden border-y border-border bg-[#F2F1EF]">
        <MiniMap pins={card.pins} />
        {/* Over the map but under Leaflet's credit line, which stays clickable. */}
        <Link href={`${BASE}/${card.place.slug}`} aria-label={`Map of public art in ${card.place.name}`} className="absolute inset-0 z-[500]" />
      </div>
      <ul className="mt-2.5">
        {card.places.map((p) => (
          <li key={p.slug}>
            <Link href={`${BASE}/${p.slug}`} className="group flex justify-between text-sm leading-7">
              <span className="underline-offset-[3px] group-hover:underline">{p.name}</span>
              <span className="text-[13px] text-[color:var(--fg-muted)]">{p.works.toLocaleString("en-NZ")}</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={BASE} className="mt-1.5 inline-block text-[13px] underline underline-offset-[3px]">
        All {card.total.toLocaleString("en-NZ")} works
      </Link>
    </SideCard>
  );
}
