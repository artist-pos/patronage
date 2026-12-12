"use client";

import { useState } from "react";

// ── Luminance detection ────────────────────────────────────────────────────────
// Samples the four corners of the image (20px inset) via a hidden canvas.
// Transparent pixels are composited against the page paper (250, 250, 249)
// before calculating perceived luminance. Returns true if the image reads as
// dark (a white well shows it better than the warm grey one). Falls back
// silently on CORS errors.

function detectIsDark(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const s = Math.min(20, Math.floor(Math.min(w, h) / 4));
  const regions = [
    { x: 0, y: 0 },
    { x: w - s, y: 0 },
    { x: 0, y: h - s },
    { x: w - s, y: h - s },
  ];

  let total = 0;
  let count = 0;
  for (const { x, y } of regions) {
    const { data } = ctx.getImageData(x, y, s, s);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      const r = data[i] * a + 250 * (1 - a);
      const g = data[i + 1] * a + 250 * (1 - a);
      const b = data[i + 2] * a + 249 * (1 - a);
      total += 0.299 * r + 0.587 * g + 0.114 * b;
      count++;
    }
  }
  return count > 0 && total / count < 128;
}

function sampleLuminance(src: string): Promise<boolean | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        resolve(detectIsDark(ctx, canvas.width, canvas.height));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface Props {
  imageUrl: string | null;
  alt: string;
  type: string;
  priority?: boolean;
}

/**
 * The card's logo well. Fixed 200px height with object-fit: contain, so logos
 * and posters are never cropped (see CLAUDE.md, fragile area 3). Status now
 * lives in the card footer, so there are no ribbons over the image.
 */
export function OpportunityImageArea({ imageUrl, alt, type, priority = false }: Props) {
  const [isDark, setIsDark] = useState<boolean | null>(null);
  const bgColor = isDark === true ? "#ffffff" : "#F0EFEC";

  async function handleImgLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    if (isDark !== null) return;
    const result = await sampleLuminance((e.currentTarget as HTMLImageElement).src);
    if (result !== null) setIsDark(result);
  }

  return (
    <div className="relative h-[200px] w-full shrink-0 overflow-hidden" style={{ backgroundColor: bgColor }}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          onLoad={handleImgLoad}
          className="absolute inset-0 h-full w-full"
          style={{ objectFit: "contain", objectPosition: "center", display: "block" }}
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center px-1 text-center text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-subtle)]">
          {type}
        </span>
      )}
    </div>
  );
}
