"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

interface TabItem {
  key: string;
  label: React.ReactNode;
  /** Optional count shown faded after the label. */
  count?: number;
  /** Link tabs navigate; button tabs call onSelect. */
  href?: string;
}

interface Props {
  items: TabItem[];
  active: string;
  onSelect?: (key: string) => void;
  label: string;
  className?: string;
}

/**
 * Underline tabs: move between pages of one thing ("All work · Featured ·
 * Series"). The active tab carries an ink underline. Wraps instead of
 * scrolling sideways.
 */
export function Tabs({ items, active, onSelect, label, className }: Props) {
  return (
    <nav aria-label={label} className={cn("ui-tabs border-b border-border", className)}>
      {items.map((t) => {
        const on = t.key === active;
        const body = (
          <>
            {t.label}
            {typeof t.count === "number" && <span className="ml-1.5 text-[color:var(--fg-subtle)]">{t.count}</span>}
          </>
        );
        return t.href ? (
          <Link key={t.key} href={t.href} aria-current={on ? "page" : undefined}>
            {body}
          </Link>
        ) : (
          <button key={t.key} type="button" aria-selected={on} onClick={() => onSelect?.(t.key)}>
            {body}
          </button>
        );
      })}
    </nav>
  );
}
