"use client";

import { useEffect, useState } from "react";

interface Props {
  items: { id: string; title: string }[];
}

/** Sticky guide list; the guide in view is marked. */
export function ResourcesToc({ items }: Props) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);

  return (
    <nav aria-label="Guides">
      <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--fg-subtle)]">Guides</h4>
      {items.map((it, i) => (
        <a
          key={it.id}
          href={`#${it.id}`}
          className={`grid grid-cols-[26px_minmax(0,1fr)] py-[7px] text-sm leading-[19px] transition-colors hover:text-foreground ${
            active === it.id ? "text-foreground" : "text-[#57534E]"
          }`}
        >
          <span className="text-[color:var(--fg-subtle)]">{i + 1}</span>
          {it.title}
        </a>
      ))}
    </nav>
  );
}
