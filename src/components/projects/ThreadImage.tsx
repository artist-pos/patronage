"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { ZoomableImage } from "@/components/ui/ZoomableImage";

interface Props {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  style?: React.CSSProperties;
  className?: string;
}

/** A thread picture. Tap it to see it full screen, where it pinches and zooms. */
export function ThreadImage({ src, alt, width, height, style, className }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="View full screen" className="block w-full cursor-zoom-in @3xl:w-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" width={width} height={height} style={style} className={className} />
      </button>
      {open && typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            className="fixed inset-0 z-[60] bg-[#0c0a09]"
            onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          >
            <ZoomableImage src={src} alt={alt} className="h-full w-full" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              autoFocus
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center bg-black/60 text-white transition-colors hover:bg-black"
            >
              <X className="h-5 w-5" />
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
