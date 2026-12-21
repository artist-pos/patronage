"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import type { PaWorkPin } from "@/lib/public-art";
import { artistLine, isGone, nzNumber, statusText, yearText } from "@/lib/public-art-format";

const PaMap = dynamic(() => import("./PaMap"), { ssr: false, loading: () => <div className="h-full w-full bg-[#F2F1EF]" /> });

interface Props {
  country: string;
  countryName: string;
  place: { slug: string; name: string };
  /** Names of the towns inside a region or district, by slug. */
  places: Record<string, string>;
  works: PaWorkPin[];
  suburbs: Record<string, string>;
  labels: Record<string, { label: string; plural: string }>;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function PlaceExplorer({ country, countryName, place, places, works, suburbs, labels }: Props) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [view, setView] = useState<"map" | "list">("map");
  const [sel, setSel] = useState<string | null>(null);

  // Open on a work named in the address (#a412), so a shared link lands on it.
  useEffect(() => {
    const m = /^#a(\d+)$/.exec(window.location.hash);
    if (m) {
      const w = works.find((x) => x.code === Number(m[1]));
      if (w) setSel(w.id);
    }
  }, [works]);

  const types = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of works) m.set(w.type, (m.get(w.type) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [works]);

  const shown = useMemo(() => {
    const n = norm(q.trim());
    return works.filter((w) => {
      if (type && w.type !== type) return false;
      if (!n) return true;
      return norm(`${w.title} ${w.artists.join(" ")} ${suburbs[w.areaId] ?? ""} ${places[w.place ?? ""] ?? ""} ${w.materials ?? ""}`).includes(n);
    });
  }, [works, q, type, suburbs, places]);

  const pins = useMemo(
    () => shown.filter((w) => w.lat != null && w.lng != null).map((w) => ({ id: w.id, lat: w.lat!, lng: w.lng!, gone: isGone(w.status) })),
    [shown],
  );
  const selected = sel ? works.find((w) => w.id === sel) ?? null : null;

  function choose(id: string) {
    setSel(id);
    const w = works.find((x) => x.id === id);
    if (w) history.replaceState(null, "", `#a${w.code}`);
  }
  function close() {
    setSel(null);
    history.replaceState(null, "", window.location.pathname);
  }

  const where = (w: PaWorkPin) => [suburbs[w.areaId], places[w.place ?? ""] ?? place.name].filter(Boolean).join(", ");

  return (
    <div className="relative flex flex-col md:block md:h-[calc(100vh-60px)] md:min-h-[640px]">
      {/* Panel: on phones it sits above the map; on wider screens it floats over it. */}
      <div className="z-[500] border-b border-[#E7E5E4] bg-white p-4 md:absolute md:left-6 md:top-6 md:w-[520px] md:border md:shadow-[0_2px_12px_rgba(12,10,9,.06)]">
        <nav aria-label="Breadcrumb" className="mb-1 text-[13px] text-[#737373]">
          <Link href={`/public-art/${country}`} className="underline underline-offset-[3px] hover:text-foreground">{countryName}</Link> / {place.name}
        </nav>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h1 className="min-w-0 text-xl leading-[26px] tracking-[-0.01em]">
            Public art in {place.name}
            <span className="ml-2.5 text-[13px] text-[#737373]">{nzNumber(shown.length)} works</span>
          </h1>
          <span className="flex shrink-0 border border-[#D6D3D1] text-[13px]" role="group" aria-label="View">
            {(["map", "list"] as const).map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
                className={`h-8 px-3 capitalize ${view === v ? "bg-foreground text-white" : "bg-white text-[#44403C] hover:text-foreground"}`}>
                {v}
              </button>
            ))}
          </span>
        </div>
        <label className="flex h-10 items-center gap-2 border border-[#D6D3D1] bg-white px-2.5 text-[#737373] focus-within:border-foreground">
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search works, artists or streets" aria-label="Search works, artists or streets"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none" />
        </label>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {types.map(([t, n]) => (
            <button key={t} type="button" onClick={() => setType(type === t ? null : t)} aria-pressed={type === t}
              className={`inline-flex h-8 items-center gap-1.5 border px-3 text-[13px] ${type === t ? "border-foreground bg-foreground text-white" : "border-[#D6D3D1] bg-white hover:border-foreground"}`}>
              {labels[t]?.plural ?? t} <i className={`not-italic ${type === t ? "text-[#D6D3D1]" : "text-[#78716C]"}`}>{nzNumber(n)}</i>
            </button>
          ))}
        </div>
        {view === "list" && (
          <div className="mt-3.5 max-h-[60vh] overflow-y-auto border-t border-[#E7E5E4] md:max-h-[480px]">
            {shown.slice(0, 400).map((w) => (
              <button key={w.id} type="button" onClick={() => choose(w.id)}
                className="group grid h-14 w-full grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#E7E5E4] px-0.5 text-left">
                <span className={`h-[9px] w-[9px] rounded-full ${isGone(w.status) ? "bg-white shadow-[inset_0_0_0_1.5px_#78716C]" : "bg-foreground"}`} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] leading-5 group-hover:underline group-hover:underline-offset-[3px]">{w.title}</span>
                  <small className="block truncate text-[12.5px] leading-[17px] text-[#78716C]">{[artistLine(w.artists), suburbs[w.areaId], places[w.place ?? ""]].filter(Boolean).join(" · ")}</small>
                </span>
                <span className="text-xs text-[#A8A29E]">{yearText(w.yearStart, w.yearEnd, w.circa)}</span>
              </button>
            ))}
            {shown.length > 400 && <p className="py-3 text-[13px] text-[#737373]">Showing 400 of {nzNumber(shown.length)}. Search to narrow it down.</p>}
          </div>
        )}
      </div>

      <div className="h-[70vh] md:absolute md:inset-0 md:h-auto">
        <PaMap pins={pins} selectedId={sel} onSelect={choose} zoomPosition="topright" className="h-full w-full" />
      </div>

      {selected && (
        <div role="dialog" aria-label={selected.title}
          className="fixed inset-x-0 bottom-0 z-[600] border-t border-[#E7E5E4] bg-white p-5 shadow-[0_-2px_12px_rgba(12,10,9,.08)] md:absolute md:bottom-6 md:left-auto md:right-6 md:w-[380px] md:border md:shadow-[0_2px_12px_rgba(12,10,9,.08)]">
          <div className="flex items-start justify-between gap-3">
            <span className="pt-[3px] text-[11px] uppercase leading-[14px] tracking-[0.08em] text-[#A8A29E]">
              {[labels[selected.type]?.label, yearText(selected.yearStart, selected.yearEnd, selected.circa)].filter(Boolean).join(" · ")}
            </span>
            <button type="button" onClick={close} aria-label="Close" className="-mr-2 -mt-1.5 flex h-7 w-7 items-center justify-center text-[#737373] hover:text-foreground">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-1.5 text-2xl leading-[29px] tracking-[-0.01em]">{selected.title}</div>
          {selected.artists.length > 0 && <div className="mt-1.5 text-[15px]">{artistLine(selected.artists)}</div>}
          <div className="mt-1 text-[13px] text-[#737373]">{where(selected)}</div>
          {statusText(selected.status, selected.statusRecorded) && isGone(selected.status) && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] text-[#44403C]">
              <b className="inline-block h-2 w-2 rounded-full bg-white shadow-[inset_0_0_0_1.5px_#78716C]" />
              {statusText(selected.status, selected.statusRecorded)}
            </div>
          )}
          <div className="mt-4 flex items-center gap-2">
            <Link href={`/public-art/${country}/${selected.place ?? place.slug}/${selected.slug}`} className="btn btn-brand h-10 px-4">
              Open <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {selected.lat != null && (
              <a className="btn btn-outline h-10 px-4" target="_blank" rel="noopener noreferrer"
                href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}`}>
                Directions
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
