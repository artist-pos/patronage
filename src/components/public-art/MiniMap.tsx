"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const PaMap = dynamic(() => import("./PaMap"), { ssr: false });

/**
 * A still, card-sized map. It loads only once it's near the screen: a copy hidden by CSS (Explore's sidebar on a
 * phone) never loads Leaflet or tiles, and never tries to fit itself to a box with no size.
 */
export function MiniMap({ area, pins }: { /** Which area the pins cover: a new one draws a new map, fitted to it. */ area: string; pins: { id: string; lat: number; lng: number; gone: boolean }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setNear(true);
        io.disconnect();
      },
      { rootMargin: "200px" },
    );
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={box} className="h-full w-full">
      {near && <PaMap key={area} pins={pins} still mini className="h-full w-full" />}
    </div>
  );
}
