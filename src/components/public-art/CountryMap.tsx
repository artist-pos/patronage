"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";

const PaMap = dynamic(() => import("./PaMap"), { ssr: false, loading: () => <div className="h-full w-full bg-[#F2F1EF]" /> });

export interface CountryPlace { slug: string; name: string; count: number; lat: number | null; lng: number | null; region: string }

const NZ_BOUNDS: [[number, number], [number, number]] = [[-47.4, 166.4], [-34.4, 178.6]];

/** Every place with works as a dot sized by its count; the biggest are labelled. Click to open the place. */
export function CountryMap({ country, places }: { country: string; places: CountryPlace[] }) {
  const router = useRouter();
  const pins = useMemo(
    () => places.filter((p) => p.lat != null && p.lng != null).map((p) => ({ id: p.slug, lat: p.lat!, lng: p.lng!, count: p.count, label: p.name })),
    [places],
  );
  return (
    <PaMap
      pins={pins}
      bounds={country === "new-zealand" ? NZ_BOUNDS : undefined}
      labels={16}
      onSelect={(slug) => router.push(`/public-art/${country}/${slug}`)}
      className="h-full w-full"
    />
  );
}

/** Find a place by name. */
export function PlaceSearch({ country, places }: { country: string; places: CountryPlace[] }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const n = q.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!n) return [];
    return places.filter((p) => p.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(n)).slice(0, 8);
  }, [q, places]);
  return (
    <div className="relative flex-1">
      <label className="flex h-11 items-center gap-2 border border-[#D6D3D1] bg-white px-3 text-[#737373] focus-within:border-foreground">
        <Search className="h-4 w-4 shrink-0" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a town or city"
          aria-label="Find a town or city"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none"
        />
      </label>
      {hits.length > 0 && (
        <div className="absolute left-0 right-0 top-full z-[1000] border border-t-0 border-[#D6D3D1] bg-white">
          {hits.map((p) => (
            <a key={p.slug} href={`/public-art/${country}/${p.slug}`} className="flex items-baseline justify-between gap-3 px-3 py-2 text-[15px] hover:bg-[#F5F4F1]">
              <span>{p.name} <span className="text-[13px] text-[#78716C]">{p.region}</span></span>
              <span className="text-[13px] text-[#78716C]">{p.count.toLocaleString("en-NZ")}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
