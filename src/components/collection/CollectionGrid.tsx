"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  bulkSetPublic,
  removeFromCollection,
  togglePublic,
} from "@/app/dashboard/collection/actions";
import type { CollectionEntry } from "@/lib/collection";

interface Props {
  entries: CollectionEntry[];
  /** Heading above the grid, e.g. "All works" or a collection name. */
  label?: string;
}

export function CollectionGrid({ entries, label = "All works" }: Props) {
  const router = useRouter();
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedCount = selected.size;
  const allSelected = useMemo(
    () => entries.length > 0 && selected.size === entries.length,
    [entries, selected],
  );

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(entries.map((e) => e.membership.id)));
  }

  function handleBulkPublish(isPublic: boolean) {
    if (selectedCount === 0) return;
    setBulkError(null);
    startTransition(async () => {
      const result = await bulkSetPublic(Array.from(selected), isPublic);
      if (result.error) {
        setBulkError(result.error);
        return;
      }
      setSelected(new Set());
      setSelectMode(false);
      router.refresh();
    });
  }

  const small = "text-[13px] text-[color:var(--ink3)] hover:text-foreground disabled:opacity-50";

  return (
    <div>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">{label}</span>
        <div className="flex flex-wrap items-center gap-3">
          {selectMode && (
            <>
              <button type="button" onClick={handleSelectAll} className={small}>
                {allSelected ? "Clear all" : "Select all"}
              </button>
              <span className="text-[13px] text-[color:var(--ink3)]">{selectedCount} selected</span>
              <button
                type="button"
                onClick={() => handleBulkPublish(true)}
                disabled={isPending || selectedCount === 0}
                className="btn btn-primary h-8 px-3 text-[13px] disabled:opacity-60"
              >
                Make public
              </button>
              <button
                type="button"
                onClick={() => handleBulkPublish(false)}
                disabled={isPending || selectedCount === 0}
                className="inline-flex h-8 items-center border border-[#D6D3D1] bg-white px-3 text-[13px] text-[color:var(--ink2)] hover:border-foreground hover:text-foreground disabled:opacity-60"
              >
                Make private
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setSelectMode((m) => !m);
              setSelected(new Set());
              setBulkError(null);
            }}
            className="text-[14px] text-[color:var(--ink2)] hover:text-foreground"
          >
            {selectMode ? "Done" : "Select"}
          </button>
        </div>
      </div>

      {bulkError && (
        <p className="mb-3 border border-[#B42318] bg-[#FDF3F2] px-3 py-2 text-[13px] text-[#B42318]">{bulkError}</p>
      )}

      <ul className="flex flex-wrap gap-x-3 gap-y-6">
        {entries.map((entry) => (
          <CollectionTile
            key={entry.membership.id}
            entry={entry}
            selectMode={selectMode}
            isSelected={selected.has(entry.membership.id)}
            onToggleSelected={() => toggleSelected(entry.membership.id)}
          />
        ))}
      </ul>
    </div>
  );
}

/** The status line under a tile: who has vouched for this record. */
function statusFor(entry: CollectionEntry): { label: string; wait: boolean } {
  if (entry.artwork.source === "self_registered") return { label: "Recorded by artist", wait: false };
  switch (entry.claimStatus) {
    case "confirmed": return { label: "Confirmed by artist", wait: false };
    case "resolved_by_patronage": return { label: "Resolved by Patronage", wait: false };
    case "declined": return { label: "Disputed", wait: true };
    case "pending": return { label: "Awaiting artist confirmation", wait: true };
    default: return { label: "Recorded by you", wait: false };
  }
}

interface TileProps {
  entry: CollectionEntry;
  selectMode: boolean;
  isSelected: boolean;
  onToggleSelected: () => void;
}

function CollectionTile({ entry, selectMode, isSelected, onToggleSelected }: TileProps) {
  // Optimistic toggle: flip locally, reconcile on server response. Toast keeps
  // failure visible without blocking the rest of the grid.
  const [isPublic, setIsPublic] = useState(entry.membership.is_public);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const artistName = entry.attributedArtist?.full_name ?? "Unknown artist";
  const thumb = entry.artwork.url;

  function handleTogglePublic() {
    const next = !isPublic;
    setIsPublic(next);
    setError(null);
    startTransition(async () => {
      const result = await togglePublic(entry.membership.id, next);
      if (result.error) {
        setIsPublic(!next);
        setError(result.error);
        setTimeout(() => setError(null), 5000);
      }
    });
  }

  function handleRemove() {
    if (!confirm(`Remove "${entry.artwork.title ?? "this work"}" from your collection?`)) return;
    startTransition(async () => {
      const result = await removeFromCollection(entry.membership.id);
      if (result.error) {
        setError(result.error);
        setTimeout(() => setError(null), 5000);
      }
    });
  }

  const status = statusFor(entry);
  const imageEl = (
    /* Plain <img> per CLAUDE.md: natural width at a fixed row height. */
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={thumb}
      alt={`${entry.artwork.title ?? "Untitled"} by ${artistName}`}
      className="block h-full w-auto max-w-[min(560px,80vw)] object-contain"
      loading="lazy"
    />
  );

  return (
    <li className="relative min-w-[120px] max-w-[min(560px,80vw)]">
      {selectMode ? (
        <button
          type="button"
          onClick={onToggleSelected}
          aria-pressed={isSelected}
          className={`relative block h-[180px] border-2 bg-[color:var(--well)] transition-colors sm:h-[239px] ${
            isSelected ? "border-foreground" : "border-transparent hover:border-[#D6D3D1]"
          }`}
        >
          {imageEl}
          <span
            className={`absolute left-2 top-2 flex h-[18px] w-[18px] items-center justify-center border ${
              isSelected ? "border-foreground bg-foreground text-white" : "border-[#A8A29E] bg-white"
            }`}
          >
            {isSelected && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden><path d="M5 12l5 5L20 7" /></svg>
            )}
          </span>
        </button>
      ) : (
        <Link
          href={`/dashboard/collection/${entry.membership.id}`}
          className="block h-[180px] bg-[color:var(--well)] sm:h-[239px]"
        >
          {imageEl}
        </Link>
      )}

      <p className="mt-2 truncate text-[14px] leading-[19px]">{entry.artwork.title ?? "Untitled"}</p>
      <p className="truncate text-[13px] text-[color:var(--ink3)]">{artistName}</p>
      <p className={`mt-1 flex items-center gap-1.5 text-[13px] ${status.wait ? "text-[#a45a06]" : "text-[color:var(--ink3)]"}`}>
        <b className={`inline-block h-1.5 w-1.5 ${status.wait ? "bg-[#a45a06]" : "bg-[color:var(--brand)]"}`} />
        {status.label}
      </p>

      <div className="mt-1.5 flex items-center gap-3 text-[13px]">
        <button
          type="button"
          onClick={handleTogglePublic}
          disabled={isPending}
          aria-pressed={isPublic}
          className="text-[color:var(--ink2)] underline-offset-[3px] hover:underline disabled:opacity-50"
        >
          {isPublic ? "Public" : "Private"}
        </button>
        <Link href={`/dashboard/collection/${entry.membership.id}`} className="text-[color:var(--ink3)] hover:text-foreground">
          Edit
        </Link>
        <button
          type="button"
          onClick={handleRemove}
          disabled={isPending}
          className="text-[color:var(--ink3)] hover:text-[#B42318] disabled:opacity-50"
        >
          Remove
        </button>
      </div>

      {error && <p className="mt-1 text-[13px] text-[#B42318]">{error}</p>}
    </li>
  );
}
