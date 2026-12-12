"use client";

import { useState } from "react";
import Link from "next/link";

export interface StripWork {
  href: string;
  src: string;
  title: string | null;
  /** width / height when stored; measured from the image on load when not. */
  ratio?: number | null;
}

// One fixed-height row: every work at its own aspect ratio, never cropped.
// A work that doesn't fit the width wraps onto a hidden second line, so it
// drops out whole instead of being cut off.
export function WorkStrip({ works, height = 110, fallbackLabel }: { works: StripWork[]; height?: number; fallbackLabel: string }) {
  const [measured, setMeasured] = useState<Record<number, number>>({});
  if (works.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-1.5 overflow-hidden" style={{ height }}>
      {works.map((w, i) => {
        const ratio = measured[i] ?? w.ratio ?? 1;
        return (
          <Link
            key={w.href + i}
            href={w.href}
            aria-label={w.title ?? fallbackLabel}
            title={w.title ?? undefined}
            className="group/th relative block shrink-0 overflow-hidden bg-[#F0EFEC]"
            style={{ height, width: Math.round(height * ratio) }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={w.src}
              alt=""
              loading="lazy"
              decoding="async"
              // Measure when no ratio is stored. The ref catches images that
              // finished loading before hydration, when onLoad never fires.
              ref={(el) => {
                if (!w.ratio && measured[i] == null && el?.complete && el.naturalWidth && el.naturalHeight) {
                  const r = el.naturalWidth / el.naturalHeight;
                  setMeasured((m) => (m[i] == null ? { ...m, [i]: r } : m));
                }
              }}
              onLoad={(e) => {
                if (w.ratio) return;
                const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
                if (nw && nh) setMeasured((m) => (m[i] == null ? { ...m, [i]: nw / nh } : m));
              }}
              className="absolute inset-0 h-full w-full object-cover saturate-[.4] transition-[filter] duration-200 ease-out group-hover/th:saturate-100 group-focus-visible/th:saturate-100 motion-reduce:transition-none"
            />
          </Link>
        );
      })}
    </div>
  );
}
