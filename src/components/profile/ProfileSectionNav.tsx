"use client";

import { useEffect, useState } from "react";

interface Props {
  sections: { id: string; label: string }[];
  children?: React.ReactNode;
}

/**
 * Sticky section nav under the artist identity. Highlights the section in view
 * and carries Follow / Support on the right so they stay in reach.
 */
export function ProfileSectionNav({ sections, children }: Props) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (window.scrollY < 120) setActive(sections[0]?.id);
        else if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-120px 0px -55% 0px" }
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label="Profile sections"
      className="sticky top-[52px] z-30 flex h-12 items-stretch gap-6 overflow-x-auto border-b border-border bg-background/95 px-4 backdrop-blur-lg scrollbar-hide sm:top-[60px] sm:gap-7 sm:px-6 lg:px-12"
    >
      {sections.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={active === s.id ? "true" : undefined}
          className={`-mb-px flex shrink-0 items-center border-b-2 text-[14px] transition-colors ${
            active === s.id ? "border-foreground text-foreground" : "border-transparent text-[color:var(--ink3)] hover:text-foreground"
          }`}
        >
          {s.label}
        </a>
      ))}
      {children && <span className="ml-auto hidden shrink-0 items-center gap-2 md:flex">{children}</span>}
    </nav>
  );
}
