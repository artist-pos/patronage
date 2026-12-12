"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  /** Remembers the dismissal in localStorage under this key. */
  id: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Tip: the one place an explanation may live on a screen. Temporary, one
 * per view at most, dismissed with the ×, and it stays dismissed.
 */
export function Tip({ id, className, children }: Props) {
  const storageKey = `tip:${id}`;
  // Start hidden so a dismissed tip never flashes in before hydration.
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(localStorage.getItem(storageKey) !== "1");
    } catch {
      setShow(true);
    }
  }, [storageKey]);

  if (!show) return null;

  function dismiss() {
    setShow(false);
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      /* private mode — dismissed for this visit only */
    }
  }

  return (
    <div className={cn("ui-tip", className)} role="note">
      <span className="flex-1 pt-px">{children}</span>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="flex h-6 w-6 shrink-0 items-center justify-center text-ink3 hover:bg-black/5 hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
