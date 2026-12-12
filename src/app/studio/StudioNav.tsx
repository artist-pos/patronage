"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { getGroups, sectionFromPathname } from "./sidebar-config";

interface Props {
  role: string;
  sectionDots?: Record<string, boolean>;
  sectionCounts?: Record<string, number>;
  lockedSections?: string[];
  children: React.ReactNode;
}

export function StudioNav({ role, sectionDots, sectionCounts, lockedSections, children }: Props) {
  const pathname = usePathname();
  const activeSection = sectionFromPathname(pathname);
  const locked = new Set(lockedSections ?? []);
  const groups = getGroups(role);

  return (
    <>
      {/* Mobile: horizontal scrolling tabs */}
      <div className="-mx-4 mb-6 flex overflow-x-auto border-b border-border px-4 sm:-mx-6 sm:px-6 lg:hidden">
        {groups.flatMap((g) => g.items).map(({ id, label, href }) => (
          <Link
            key={id}
            href={href}
            className={`-mb-px flex h-11 items-center gap-1 whitespace-nowrap border-b-2 px-3 text-[14px] transition-colors ${
              activeSection === id ? "border-foreground text-foreground" : "border-transparent text-[color:var(--ink3)] hover:text-foreground"
            }`}
          >
            {label}
            {locked.has(id) && <Lock className="h-3 w-3 shrink-0" />}
            {(sectionDots?.[id] || (sectionCounts?.[id] ?? 0) > 0) && (
              <span className="ml-1 inline-block h-2 w-2 rounded-full bg-[#C8321E]" aria-label="Needs attention" />
            )}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="sticky top-[84px] hidden lg:block" aria-label="Studio">
          {groups.map((g, gi) => (
            <div key={g.h}>
              <h4 className={`mb-1 text-[12px] font-normal leading-4 text-[color:var(--fg-subtle)] ${gi === 0 ? "" : "mt-6"}`}>{g.h}</h4>
              {g.items.map(({ id, label, href }) => (
                <NavLink
                  key={id}
                  href={href}
                  label={label}
                  active={activeSection === id}
                  locked={locked.has(id)}
                  attention={!!sectionDots?.[id] || (sectionCounts?.[id] ?? 0) > 0}
                  count={sectionCounts?.[id]}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}

function NavLink({
  href, label, active, locked, attention, count,
}: {
  href: string; label: string; active: boolean;
  locked: boolean; attention: boolean; count?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-8 items-center justify-between gap-2 px-2.5 text-[14px] transition-colors ${
        active ? "bg-[#F0EEEA] text-foreground" : "text-[color:var(--fg-muted)] hover:bg-[color:var(--hover)] hover:text-foreground"
      }`}
    >
      <span>{label}</span>
      <span className="flex items-center gap-1.5">
        {locked && <Lock className="h-3 w-3 text-[color:var(--ink3)]" aria-label="Locked" />}
        {attention && (
          <span
            className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#C8321E]"
            aria-label={count ? `${count} need attention` : "Needs attention"}
          />
        )}
      </span>
    </Link>
  );
}
