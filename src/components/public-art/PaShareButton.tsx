"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";

/** Native share where the device has it, otherwise copy the link. */
export function PaShareButton({ url, title, className }: { url: string; title: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const full = new URL(url, window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title, url: full });
        return;
      } catch {
        /* cancelled: fall through to nothing */
        return;
      }
    }
    await navigator.clipboard.writeText(full);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  }
  return (
    <button type="button" onClick={share} aria-label={copied ? "Link copied" : "Share"} title={copied ? "Link copied" : "Share"} className={className}>
      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
    </button>
  );
}
