"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NZ", { year: "numeric", month: "short", day: "numeric" });
}

/**
 * The thread on a work's page: its title, post count and date range, opening
 * to the same timeline Explore shows (passed in as children).
 */
export function ProjectThread({ title, organiser, dates, children }: {
  title: string;
  organiser?: string | null;
  /** created_at of each post, oldest first. */
  dates: string[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const count = dates.length;
  const first = count ? formatDate(dates[0]) : "";
  const last = count ? formatDate(dates[count - 1]) : "";
  const range = first === last ? first : `${first} – ${last}`;

  return (
    <div className="border-t border-border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between py-5 text-left transition-opacity hover:opacity-70"
        aria-expanded={open}
      >
        <div>
          <p className="text-sm font-medium">{title}</p>
          {count > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {count} {count === 1 ? "post" : "posts"}
              {organiser ? ` · ${organiser}` : ""}
              {` · ${range}`}
            </p>
          )}
        </div>
        <div className="ml-6 flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <span>{open ? "Hide thread" : "View thread"}</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && <div className="border-t border-border pb-10 pt-8">{children}</div>}
    </div>
  );
}
