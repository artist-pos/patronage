"use client";

import { useState } from "react";
import Link from "next/link";
import { CollectionGrid } from "@/components/collection/CollectionGrid";
import { CollectionGroupsManager } from "@/components/collection/CollectionGroupsManager";
import { CopyEmbedButton } from "@/components/collection/CopyEmbedButton";
import { EmbedConfigurator } from "@/components/collection/EmbedConfigurator";
import type { CollectionGroup, PatronEmbedConfig } from "@/types/database";
import type { CollectionEntry } from "@/lib/collection";

interface Props {
  entries: CollectionEntry[];
  groups: CollectionGroup[];
  username: string;
  siteUrl: string;
  embedConfig: PatronEmbedConfig;
  /** "page" for the patron dashboard (owns its h1), "studio" inside the Studio shell. */
  variant: "page" | "studio";
}

/** The Collection board: header, collections list on the left, the works on the right. */
export function CollectionBoard({ entries, groups, username, siteUrl, embedConfig, variant }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [embedOpen, setEmbedOpen] = useState(false);

  const shown = active ? entries.filter((e) => e.membership.group_id === active) : entries;
  const activeName = active ? groups.find((g) => g.id === active)?.name ?? "Collection" : "All works";
  const Heading = variant === "page" ? "h1" : "h2";

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-[18px]">
        <div>
          <Heading className="text-[28px] font-normal leading-[34px] tracking-[-0.01em] sm:text-[32px] sm:leading-[38px]">Collection</Heading>
          <p className="mt-1.5 text-[14px] text-[color:var(--ink3)]">
            {entries.length} {entries.length === 1 ? "work" : "works"} you own
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {username && (
            <button
              type="button"
              onClick={() => setEmbedOpen((o) => !o)}
              aria-expanded={embedOpen}
              className="inline-flex h-10 items-center gap-2 border border-[#D6D3D1] bg-white px-4 text-[14px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="M16 18l6-6-6-6M8 6l-6 6 6 6" /></svg>
              Embed on your website
            </button>
          )}
          <Link href="/dashboard/collection/upload" className="btn btn-primary h-10 gap-2 px-4">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            Add to collection
          </Link>
        </div>
      </div>

      {embedOpen && username && (
        <div className="mt-5 border border-border bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">Embed on your website</span>
            <CopyEmbedButton username={username} label="Copy full collection embed" />
          </div>
          <EmbedConfigurator initialConfig={embedConfig} username={username} siteUrl={siteUrl} />
        </div>
      )}

      <div className="mt-[22px] grid grid-cols-1 gap-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
        <aside>
          {username && (
            <CollectionGroupsManager groups={groups} entries={entries} username={username} active={active} onActive={setActive} />
          )}
        </aside>
        <div className="min-w-0">
          {entries.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-4 border border-border bg-white p-[18px] text-[14px] text-[color:var(--ink3)]">
              <span>
                <span className="block text-[15px] text-foreground">Your collection starts here</span>
                Add works you own: paintings, prints, photographs, sculptures. Each record stays private until you publish it.
              </span>
              <Link href="/dashboard/collection/upload" className="inline-flex h-9 items-center border border-[#D6D3D1] bg-white px-3 text-[14px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground">
                Add your first work
              </Link>
            </div>
          ) : shown.length === 0 ? (
            <p className="border-t border-border pt-4 text-[14px] text-[color:var(--ink3)]">Nothing in {activeName} yet.</p>
          ) : (
            <CollectionGrid key={active ?? "all"} entries={shown} label={activeName} />
          )}
        </div>
      </div>
    </div>
  );
}
