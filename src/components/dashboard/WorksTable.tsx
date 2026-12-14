"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  rectSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  toggleFeaturedWork,
  toggleHidePortfolioWork,
  toggleHideAvailable,
  deletePortfolioWork,
  unlistWork,
  archiveWork,
  reorderWorks,
} from "@/app/profile/available-work-actions";
import { toggleSeriesFeatured } from "@/app/studio/series/actions";
import {
  requestArtworkDeletion,
  removeFromArtistProfile,
} from "@/app/profile/artwork-delete-actions";
import { formatPrice } from "@/lib/format-price";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";

// ── Types ───────────────────────────────────────────────────────────────────

export type WorkStatus = "archival" | "for-sale" | "sold";
export type WorksFilter = "all" | "for-sale" | "sold" | "featured" | "archival" | "hidden" | "series";

export interface WorkItem {
  id: string;
  url: string;
  caption: string | null;
  description?: string | null;
  title: string | null;
  year: number | null;
  medium: string | null;
  dimensions: string | null;
  content_type: string;
  price_cents: number | null;
  is_poa: boolean;
  price_currency: string;
  is_available: boolean;
  is_featured: boolean;
  hide_available: boolean;
  hide_price: boolean;
  hide_from_archive: boolean;
  position: number;
  created_at: string;
  current_owner_id: string;
  hidden_from_artist: boolean;
  ledger_id?: string | null;
  status: WorkStatus;
}

export interface SeriesRow {
  _kind: "series";
  id: string;
  title: string;
  hero_image_url: string | null;
  artworkCount: number;
  is_featured: boolean;
  position: number;
}

type MergedItem = WorkItem | SeriesRow;

function isSeries(item: MergedItem): item is SeriesRow {
  return "_kind" in item && item._kind === "series";
}

const MAX_FEATURED = 8;

const STATUS_LABEL: Record<WorkStatus | "series", string> = {
  archival: "Archival",
  "for-sale": "For sale",
  sold: "Sold",
  series: "Series",
};

function byPosition(a: MergedItem, b: MergedItem) {
  return (a.position ?? 9999) - (b.position ?? 9999);
}

function matchesFilter(item: MergedItem, filter: WorksFilter): boolean {
  switch (filter) {
    case "all":      return true;
    case "featured": return item.is_featured;
    case "archival": return isSeries(item) || item.status === "archival";
    case "for-sale": return !isSeries(item) && item.status === "for-sale";
    case "sold":     return !isSeries(item) && item.status === "sold";
    case "hidden":   return !isSeries(item) && item.status === "archival" && item.hide_from_archive;
    case "series":   return isSeries(item);
  }
}

// ── Shared UI helpers ─────────────────────────────────────────────────────────

function useOutsideClick(ref: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onClose]);
}

interface MenuItem { label: string; onClick: () => void; destructive?: boolean; disabled?: boolean }

function MoreMenu({ items, align = "right" }: { items: MenuItem[]; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, () => setOpen(false));
  if (items.length === 0) return null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
        aria-label="More actions"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
          <circle cx="8" cy="3" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="8" cy="13" r="1.5" />
        </svg>
      </button>
      {open && (
        <div className={`absolute ${align === "right" ? "right-0" : "left-0"} top-full mt-1 bg-background border border-border shadow-md z-50 py-1 min-w-[160px]`}>
          {items.map((item) => (
            <button
              key={item.label}
              onClick={() => { item.onClick(); setOpen(false); }}
              disabled={item.disabled}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors disabled:opacity-40 ${
                item.destructive ? "text-destructive hover:bg-destructive/10" : "text-foreground hover:bg-muted/60"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Badge({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span className={`text-xs px-1.5 py-0.5 leading-none border ${muted ? "border-border text-muted-foreground" : "border-black font-medium"}`}>
      {children}
    </span>
  );
}

function StatusPill({ status }: { status: WorkStatus | "series" }) {
  const tone =
    status === "for-sale" ? "bg-stone-900 text-white border-stone-900"
    : status === "sold"   ? "bg-stone-100 text-stone-500 border-stone-200"
    : "bg-stone-100 text-stone-600 border-stone-200";
  return (
    <span className={`text-xs px-2 py-0.5 leading-none rounded-full border ${tone}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function Thumb({ url, caption, type, size = "sm" }: { url: string | null; caption: string | null; type?: string; size?: "sm" | "lg" }) {
  const box = size === "lg" ? "w-full aspect-square" : "w-11 h-11";
  return (
    <div className={`${box} shrink-0 overflow-hidden bg-muted border border-border`}>
      {url && (!type || type === "image") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={caption ?? ""} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <span className="text-[9px] uppercase tracking-widest text-muted-foreground">{type ?? "—"}</span>
        </div>
      )}
    </div>
  );
}

function DragHandle({ listeners, attributes, className = "" }: { listeners: ReturnType<typeof useSortable>["listeners"]; attributes: ReturnType<typeof useSortable>["attributes"]; className?: string }) {
  return (
    <button
      {...attributes}
      {...listeners}
      className={`flex items-center justify-center text-muted-foreground/40 hover:text-muted-foreground transition-colors cursor-grab active:cursor-grabbing ${className}`}
      aria-label="Drag to reorder"
    >
      <svg width="10" height="14" viewBox="0 0 10 16" fill="currentColor">
        <circle cx="3" cy="3" r="1.5" /><circle cx="7" cy="3" r="1.5" />
        <circle cx="3" cy="8" r="1.5" /><circle cx="7" cy="8" r="1.5" />
        <circle cx="3" cy="13" r="1.5" /><circle cx="7" cy="13" r="1.5" />
      </svg>
    </button>
  );
}

function StarButton({ active, disabled, onClick }: { active: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={active ? "Remove from featured" : "Feature on profile"}
      className={`w-7 h-7 flex items-center justify-center transition-colors disabled:opacity-40 ${
        active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <svg width="13" height="13" viewBox="0 0 16 16" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5">
        <path d="M8 1l1.854 3.756L14 5.528l-3 2.924.708 4.128L8 10.57l-3.708 1.98.708-4.128L2 5.528l4.146-.772z" />
      </svg>
    </button>
  );
}

function EditLink({ href }: { href: string }) {
  return (
    <Link href={href} className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors" title="Edit">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M11.5 2.5a1.5 1.5 0 012.121 2.121l-8.5 8.5L2 14l.879-3.121 8.621-8.379z" />
      </svg>
    </Link>
  );
}

// ── Per-item action wiring ────────────────────────────────────────────────────

interface ItemHandlers {
  onToggleFeatured: (item: MergedItem) => void;
  onToggleHideArchive: (item: WorkItem) => void;
  onDelete: (item: WorkItem) => void;
  onToggleHideListing: (item: WorkItem) => void;
  onUnlist: (item: WorkItem) => void;
  onArchive: (item: WorkItem) => void;
  onRemoveFromProfile: (item: WorkItem) => void;
  onRequestDeletion: (item: WorkItem) => void;
}

function editHref(item: MergedItem): string | null {
  if (isSeries(item)) return `/studio/series/${item.id}`;
  if (item.status === "sold") return null;
  return `/studio/works/${item.id}`;
}

function menuItemsFor(item: MergedItem, busy: boolean, h: ItemHandlers): MenuItem[] {
  if (isSeries(item)) return [];
  const d = busy;
  if (item.status === "archival") {
    return [
      { label: item.hide_from_archive ? "Show in archive" : "Hide from archive", onClick: () => h.onToggleHideArchive(item), disabled: d },
      { label: "Delete", onClick: () => h.onDelete(item), destructive: true, disabled: d },
    ];
  }
  if (item.status === "for-sale") {
    return [
      { label: item.hide_available ? "Show listing" : "Hide listing", onClick: () => h.onToggleHideListing(item), disabled: d },
      { label: "Remove from profile", onClick: () => h.onUnlist(item), disabled: d },
      { label: "Archive", onClick: () => h.onArchive(item), destructive: true, disabled: d },
    ];
  }
  // sold
  return [
    ...(!item.hidden_from_artist ? [{ label: "Remove from profile", onClick: () => h.onRemoveFromProfile(item), disabled: d }] : []),
    { label: "Request deletion", onClick: () => h.onRequestDeletion(item), destructive: true, disabled: d },
  ];
}

function secondaryLine(item: MergedItem): string {
  if (isSeries(item)) return `${item.artworkCount} ${item.artworkCount === 1 ? "work" : "work"}s`;
  if (item.status === "for-sale") {
    return item.hide_price ? "Price hidden" : (formatPrice(item.price_cents, item.price_currency, item.is_poa) ?? "—");
  }
  if (item.status === "sold") {
    const date = new Date(item.created_at).toLocaleDateString("en-NZ", { year: "numeric", month: "short" });
    const price = formatPrice(item.price_cents, item.price_currency, item.is_poa);
    return price ? `${date} · ${price}` : date;
  }
  return `${item.year ?? new Date(item.created_at).getFullYear()}${item.medium ? ` · ${item.medium}` : ""}`;
}

// ── Sortable item (list row + grid tile) ──────────────────────────────────────

function SortableItem({
  item, view, draggable, busy, stats, handlers,
}: {
  item: MergedItem;
  view: "list" | "grid";
  draggable: boolean;
  busy: boolean;
  stats?: { view: number; play: number; saves?: number };
  handlers: ItemHandlers;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !draggable });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  const status: WorkStatus | "series" = isSeries(item) ? "series" : item.status;
  const title = isSeries(item) ? item.title : (item.title ?? item.caption ?? "Untitled");
  const thumbUrl = isSeries(item) ? item.hero_image_url : item.url;
  const thumbType = isSeries(item) ? "image" : item.content_type;
  const dimmed = !isSeries(item) && item.status === "sold" && item.hidden_from_artist;
  const href = editHref(item);
  const menu = menuItemsFor(item, busy, handlers);
  const provenanceHref = !isSeries(item) && item.status === "sold" && item.ledger_id ? `/provenance/${item.ledger_id}` : null;
  const isMedia = !isSeries(item) && (item.content_type === "audio" || item.content_type === "video");

  const actions = (
    <>
      <StarButton active={item.is_featured} disabled={busy} onClick={() => handlers.onToggleFeatured(item)} />
      {href && <EditLink href={href} />}
      <MoreMenu items={menu} />
    </>
  );

  const pills = (
    <>
      <StatusPill status={status} />
      {item.is_featured && <Badge>★</Badge>}
      {!isSeries(item) && item.hide_from_archive && item.status !== "for-sale" && <Badge muted>Hidden</Badge>}
      {!isSeries(item) && item.hide_available && item.status === "for-sale" && <Badge muted>Hidden</Badge>}
      {dimmed && <Badge muted>Hidden</Badge>}
    </>
  );

  if (view === "grid") {
    // R11 Studio board tile: the work at its own proportions, 176px tall; Feature on hover.
    const hidden = !isSeries(item) && ((item.hide_from_archive && item.status !== "for-sale") || (item.hide_available && item.status === "for-sale") || dimmed);
    const sell = isSeries(item) ? `Series · ${secondaryLine(item)}` : item.status === "sold" ? "Sold" : item.status === "for-sale" ? "Listed for sale" : "";
    const sub = isSeries(item) ? "" : [item.year ?? "", item.medium ?? ""].filter(Boolean).join(" · ");
    const open = href ?? provenanceHref ?? "#";
    return (
      <div ref={setNodeRef} style={style} className={`group w-fit ${dimmed ? "opacity-50" : ""}`}>
        <div className="relative">
          <Link href={open} className="block">
            {thumbUrl && (!thumbType || thumbType === "image") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbUrl} alt={title} className="block h-[176px] w-auto max-w-[420px] object-contain" />
            ) : (
              <span className="flex h-[176px] w-[176px] items-center justify-center bg-[#F0EEEA] text-[11px] uppercase tracking-[0.14em] text-[color:var(--ink3)]">{thumbType ?? "Work"}</span>
            )}
          </Link>
          {hidden && <span className="absolute left-1.5 top-1.5 bg-white px-1.5 text-[12px] leading-[22px]">Hidden</span>}
          <button
            type="button"
            onClick={() => handlers.onToggleFeatured(item)}
            disabled={busy}
            aria-pressed={item.is_featured}
            className={`absolute right-1.5 top-1.5 inline-flex h-[26px] items-center gap-1 whitespace-nowrap px-2 text-[12px] transition-opacity focus-visible:opacity-100 disabled:opacity-40 ${
              item.is_featured ? "bg-foreground text-white opacity-100" : "bg-white text-foreground opacity-0 group-hover:opacity-100"
            }`}
          >
            <svg width="11" height="11" viewBox="0 0 16 16" fill={item.is_featured ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M8 1l1.854 3.756L14 5.528l-3 2.924.708 4.128L8 10.57l-3.708 1.98.708-4.128L2 5.528l4.146-.772z" />
            </svg>
            {item.is_featured ? "Featured" : "Feature"}
          </button>
          <div className="absolute bottom-1.5 left-1.5 flex items-center bg-white opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            {draggable && <DragHandle listeners={listeners} attributes={attributes} className="h-7 w-6" />}
            {href && <EditLink href={href} />}
            <MoreMenu items={menu} align="left" />
          </div>
        </div>
        <Link href={open} className="block w-0 min-w-full">
          <span className="mt-2 block truncate text-[14px] leading-5">{title}</span>
          {sub && <span className="block truncate text-[13px] leading-5 text-[color:var(--ink3)]">{sub}</span>}
          {sell && <span className={`block text-[13px] leading-5 ${!isSeries(item) && item.status === "for-sale" ? "text-[color:var(--brand)]" : "text-[color:var(--ink3)]"}`}>{sell}</span>}
        </Link>
      </div>
    );
  }

  // list view
  return (
    <div ref={setNodeRef} style={style} className={`flex items-center gap-3 py-3 ${dimmed ? "opacity-50" : ""}`}>
      {draggable
        ? <DragHandle listeners={listeners} attributes={attributes} className="w-5 h-7 shrink-0" />
        : <span className="w-5 shrink-0" />}
      <Thumb url={thumbUrl} caption={title} type={thumbType} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{title}</p>
        <p className="text-xs text-muted-foreground truncate">{secondaryLine(item)}</p>
        {provenanceHref && (
          <a href={provenanceHref} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            {(item as WorkItem).ledger_id}
          </a>
        )}
      </div>
      {stats && (
        <div className="hidden sm:flex items-center gap-2 shrink-0 text-xs text-muted-foreground">
          {stats.view > 0 && <span>👁 {stats.view}</span>}
          {isMedia && stats.play > 0 && <span>▶ {stats.play}</span>}
          {/* Saves to other people's boards (224). Only the artist sees this. */}
          {(stats.saves ?? 0) > 0 && <span title="Saved to boards — only you can see this">Saved {stats.saves}×</span>}
        </div>
      )}
      <div className="flex items-center gap-1.5 shrink-0">{pills}</div>
      <div className="flex items-center gap-1 shrink-0">{actions}</div>
    </div>
  );
}

// ── For sale table (R11 Studio board) ─────────────────────────────────────────

function ListingsTable({
  items, engagementMap, busy, handlers,
}: {
  items: WorkItem[];
  engagementMap: Record<string, { view: number; play: number; saves?: number }>;
  busy: string | null;
  handlers: ItemHandlers;
}) {
  const TH = "border-b border-foreground pb-2 text-left text-[12px] font-normal text-[color:var(--ink3)]";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] border-collapse text-[14px]">
        <thead>
          <tr>
            <th className={`${TH} w-[88px]`} />
            <th className={TH}>Work</th>
            <th className={TH}>Price</th>
            <th className={TH}>How it sells</th>
            <th className={TH}>Listing</th>
            <th className={TH}>Interest · only you</th>
            <th className={TH}>Status</th>
            <th className={TH} />
          </tr>
        </thead>
        <tbody>
          {items.map((w) => {
            const sold = w.status === "sold";
            const title = w.title ?? w.caption ?? "Untitled";
            const s = engagementMap[w.id];
            const interest = sold || !s ? "" : `${s.view} view${s.view === 1 ? "" : "s"} · ${s.saves ?? 0} save${(s.saves ?? 0) === 1 ? "" : "s"}`;
            const act = sold
              ? (w.ledger_id ? { l: "See record", h: `/provenance/${w.ledger_id}` } : null)
              : { l: "Edit listing", h: `/studio/works/${w.id}` };
            return (
              <tr key={w.id} className={`border-b border-border align-middle ${sold && w.hidden_from_artist ? "opacity-50" : ""}`}>
                <td className="py-2.5 pr-4">
                  {w.content_type === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={w.url} alt="" className="block h-14 w-[72px] object-cover" />
                  ) : (
                    <span className="flex h-14 w-[72px] items-center justify-center bg-[#F0EEEA] text-[10px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">{w.content_type}</span>
                  )}
                </td>
                <td className="py-2.5 pr-4">
                  {act ? <Link href={act.h} className="border-b border-[#A8A29E] hover:border-foreground">{title}</Link> : title}
                  <p className="text-[13px] text-[color:var(--ink3)]">{w.ledger_id ?? "Recorded"}</p>
                </td>
                <td className="py-2.5 pr-4">{w.hide_price ? "Price hidden" : (formatPrice(w.price_cents, w.price_currency, w.is_poa) ?? "—")}</td>
                <td className="py-2.5 pr-4">{w.is_poa ? "Price on request" : "Buy now"}</td>
                <td className="py-2.5 pr-4 text-[13px] text-[color:var(--ink3)]">{sold ? "—" : w.hide_available ? "Hidden" : "Shown in Gallery"}</td>
                <td className="py-2.5 pr-4 text-[13px] text-[color:var(--ink3)]">{interest}</td>
                <td className="py-2.5 pr-4">
                  <span className={`inline-flex h-[22px] items-center whitespace-nowrap border px-2 text-[12px] ${sold ? "border-foreground bg-foreground text-white" : "border-[color:var(--brand)] text-[color:var(--brand)]"}`}>
                    {sold ? "Sold" : "Listed"}
                  </span>
                </td>
                <td className="py-2.5 text-right">
                  <span className="inline-flex items-center gap-1">
                    {act && <Link href={act.h} className="inline-flex h-7 items-center px-2 text-[13px] text-[#44403C] hover:bg-[#EDEBE8]">{act.l}</Link>}
                    <MoreMenu items={menuItemsFor(w, busy === w.id, handlers)} />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Manager ───────────────────────────────────────────────────────────────────

interface Props {
  works: WorkItem[];
  seriesItems: SeriesRow[];
  featuredCount: number;
  engagementMap?: Record<string, { view: number; play: number; saves?: number }>;
  filter: WorksFilter;
  view: "list" | "grid" | "table";
  /** Reports the live featured count, for the "Featured on profile · N of 8" tab. */
  onFeaturedCount?: (n: number) => void;
}

export function WorksManager({ works, seriesItems, engagementMap = {}, filter, view, onFeaturedCount }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<MergedItem[]>(() => [...seriesItems, ...works].sort(byPosition));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    item: MergedItem;
    action: "delete" | "unlist" | "archive" | "requestDeletion";
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const featuredCount = items.filter(i => i.is_featured).length;
  useEffect(() => { onFeaturedCount?.(featuredCount); }, [featuredCount, onFeaturedCount]);
  const draggable = filter === "all" && view !== "table";
  const displayed = items.filter(i => matchesFilter(i, filter));

  function showError(msg: string) {
    setError(msg);
    setTimeout(() => setError(null), 4000);
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex(i => i.id === active.id);
    const newIndex = items.findIndex(i => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(items, oldIndex, newIndex);
    setItems(reordered);
    const result = await reorderWorks(reordered.map(i => ({ id: i.id, kind: isSeries(i) ? "series" as const : "artwork" as const })));
    if (result.error) showError(result.error);
  }

  function patch(id: string, updates: Partial<WorkItem>) {
    setItems(prev => prev.map(i => (i.id === id && !isSeries(i) ? { ...i, ...updates } : i)));
  }

  const handlers: ItemHandlers = {
    onToggleFeatured: async (item) => {
      const current = item.is_featured;
      if (!current && featuredCount >= MAX_FEATURED) {
        showError(`You can feature up to ${MAX_FEATURED} works. Unfeature one first.`);
        return;
      }
      setBusy(item.id);
      const result = isSeries(item)
        ? await toggleSeriesFeatured(item.id, !current)
        : await toggleFeaturedWork(item.id, !current, featuredCount);
      if (result.error) showError(result.error);
      else setItems(prev => prev.map(i => (i.id === item.id ? { ...i, is_featured: !current } : i)));
      setBusy(null);
    },
    onToggleHideArchive: async (item) => {
      setBusy(item.id);
      const result = await toggleHidePortfolioWork(item.id, !item.hide_from_archive);
      if (result.error) showError(result.error);
      else patch(item.id, { hide_from_archive: !item.hide_from_archive });
      setBusy(null);
    },
    onDelete: (item) => {
      setConfirmAction({ item, action: "delete" });
    },
    onToggleHideListing: async (item) => {
      setBusy(item.id);
      const result = await toggleHideAvailable(item.id, !item.hide_available);
      if (result.error) showError(result.error);
      else patch(item.id, { hide_available: !item.hide_available });
      setBusy(null);
    },
    onUnlist: (item) => {
      setConfirmAction({ item, action: "unlist" });
    },
    onArchive: (item) => {
      setConfirmAction({ item, action: "archive" });
    },
    onRemoveFromProfile: async (item) => {
      setBusy(item.id);
      const result = await removeFromArtistProfile(item.id);
      if (result.error) showError(result.error);
      else patch(item.id, { hidden_from_artist: true });
      setBusy(null);
    },
    onRequestDeletion: (item) => {
      setConfirmAction({ item, action: "requestDeletion" });
    },
  };

  const CONFIRM_CONFIG: Record<string, { title: string; description: string; label: string }> = {
    delete: {
      title: "Delete work?",
      description: "This work will be permanently deleted. This cannot be undone.",
      label: "Delete work",
    },
    unlist: {
      title: "Remove listing?",
      description: "This work will be removed from your available listings and moved to Archival. It will not be deleted.",
      label: "Remove listing",
    },
    archive: {
      title: "Archive work?",
      description: "This work will move to Archival and be hidden from your profile, but provenance records are preserved.",
      label: "Archive work",
    },
    requestDeletion: {
      title: "Request deletion?",
      description: "A deletion request will be sent to the collector. They will need to approve it before the work is removed.",
      label: "Send request",
    },
  };

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    const { item, action } = confirmAction;
    setBusy(item.id);
    if (action === "delete") {
      const result = await deletePortfolioWork(item.id);
      if (result.error) showError(result.error);
      else setItems(prev => prev.filter(i => i.id !== item.id));
    } else if (action === "unlist") {
      const result = await unlistWork(item.id);
      if (result.error) showError(result.error);
      else patch(item.id, { is_available: false, status: "archival" });
    } else if (action === "archive") {
      const result = await archiveWork(item.id);
      if (result.error) showError(result.error);
      else patch(item.id, { is_available: false, hide_from_archive: true, status: "archival" });
    } else if (action === "requestDeletion") {
      const result = await requestArtworkDeletion(item.id);
      if (result.error) { showError(result.error); setBusy(null); setConfirmAction(null); return; }
      if (result.conversationId) router.push(`/messages/${result.conversationId}`);
    }
    setBusy(null);
    setConfirmAction(null);
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="text-sm text-destructive border border-destructive/30 px-3 py-2">{error}</div>
      )}

      {displayed.length === 0 ? (
        view === "table" ? (
          <div className="border border-dashed border-[#C9C4BE] px-5 py-4 text-[14px] leading-[21px]">
            {filter === "sold" ? "Nothing sold yet." : "Nothing listed for sale yet."}
          </div>
        ) : (
          <EmptyState
            title="No works match this filter"
            description="Try a different filter, or add a new work to get started."
            actionLabel="Upload a work"
            actionHref="/studio/works/new"
          />
        )
      ) : view === "table" ? (
        <ListingsTable items={displayed.filter((i): i is WorkItem => !isSeries(i))} engagementMap={engagementMap} busy={busy} handlers={handlers} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={displayed.map(i => i.id)} strategy={view === "grid" ? rectSortingStrategy : verticalListSortingStrategy}>
            {view === "grid" ? (
              <div className="flex flex-wrap items-start gap-x-4 gap-y-6">
                {displayed.map(item => (
                  <SortableItem key={item.id} item={item} view="grid" draggable={draggable}
                    busy={busy === item.id} stats={engagementMap[item.id]} handlers={handlers} />
                ))}
              </div>
            ) : (
              <div className="divide-y divide-border border-t border-border">
                {displayed.map(item => (
                  <SortableItem key={item.id} item={item} view="list" draggable={draggable}
                    busy={busy === item.id} stats={engagementMap[item.id]} handlers={handlers} />
                ))}
              </div>
            )}
          </SortableContext>
        </DndContext>
      )}

      {confirmAction && (
        <ConfirmationModal
          open
          onOpenChange={(open) => { if (!open) setConfirmAction(null); }}
          title={CONFIRM_CONFIG[confirmAction.action].title}
          description={CONFIRM_CONFIG[confirmAction.action].description}
          confirmLabel={CONFIRM_CONFIG[confirmAction.action].label}
          destructive={confirmAction.action === "delete"}
          onConfirm={executeConfirmedAction}
          isPending={busy !== null}
        />
      )}
    </div>
  );
}
