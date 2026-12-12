"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  togglePublic,
  updateMembership,
  updateCollectionArtwork,
} from "@/app/dashboard/collection/actions";
import { assignToGroup } from "@/app/dashboard/collection/group-actions";
import { SourceDocsUploader } from "./SourceDocsUploader";
import { ClaimStatusBanner } from "./ClaimStatusBanner";
import { BOX, BOX_H2, BOX_H2_NOTE, BTN2, FL, FLD, FLD_AREA, chipCls } from "./board-styles";
import type {
  ArtworkSourceDocument,
  CollectionSourceType,
  CollectionGroup,
  HolderAttributionClaim,
} from "@/types/database";
import type { CollectionEntry } from "@/lib/collection";

const SOURCE_OPTIONS: { value: CollectionSourceType; label: string }[] = [
  { value: "directly_from_artist", label: "Directly from artist" },
  { value: "gallery",              label: "Gallery" },
  { value: "auction",              label: "Auction" },
  { value: "gift",                 label: "Gift" },
  { value: "inheritance",          label: "Inheritance" },
  { value: "other",                label: "Other" },
];

interface DocWithUrl extends ArtworkSourceDocument {
  signedUrl: string | null;
}

interface Props {
  entry: CollectionEntry;
  sourceDocs: DocWithUrl[];
  groups: CollectionGroup[];
  claim?: HolderAttributionClaim | null;
  backHref?: string;
}

function autoGrow(e: React.FormEvent<HTMLTextAreaElement>) {
  const t = e.currentTarget;
  t.style.height = "auto";
  t.style.height = t.scrollHeight + "px";
}

function LockIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7.5" />
      <path d="M5.5 7V4.8a2.5 2.5 0 0 1 5 0V7" />
    </svg>
  );
}

export function CollectionDetailEditor({ entry, sourceDocs, groups, claim, backHref = "/dashboard/collection" }: Props) {
  const router = useRouter();
  const [isPublic, setIsPublic] = useState(entry.membership.is_public);

  const initialArtwork = {
    title: entry.artwork.title ?? "",
    year: entry.artwork.year ? String(entry.artwork.year) : "",
    medium: entry.artwork.medium ?? "",
    dimensions: entry.artwork.dimensions ?? "",
    edition: entry.artwork.edition ?? "",
    description: entry.artwork.description ?? "",
  };
  const initialAcquisition = {
    dateAcquiredText: entry.membership.date_acquired_text ?? "",
    sourceType: (entry.membership.source_type ?? "") as CollectionSourceType | "",
    sourceName: entry.membership.source_name ?? "",
    pricePaidAmount: entry.membership.price_paid_amount != null
      ? String(entry.membership.price_paid_amount) : "",
    pricePaidCurrency: entry.membership.price_paid_currency ?? "NZD",
    locationText: entry.membership.location_text ?? "",
    showLocationPublicly: entry.membership.show_location_publicly,
    certificateStatement: entry.membership.certificate_statement ?? "",
    groupId: entry.membership.group_id ?? "",
  };

  const [artworkDraft, setArtworkDraft] = useState(initialArtwork);
  const [acquisitionDraft, setAcquisitionDraft] = useState(initialAcquisition);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isPublicPending, startPublicTransition] = useTransition();

  const artistName = entry.attributedArtist?.full_name ?? "Unknown artist";
  const ledgerId = (entry.artwork as { ledger_id?: string | null }).ledger_id ?? null;
  const dirty =
    JSON.stringify(artworkDraft) !== JSON.stringify(initialArtwork) ||
    JSON.stringify(acquisitionDraft) !== JSON.stringify(initialAcquisition);

  function handleTogglePublic() {
    const next = !isPublic;
    setIsPublic(next);
    setError(null);
    startPublicTransition(async () => {
      const result = await togglePublic(entry.membership.id, next);
      if (result.error) { setIsPublic(!next); setError(result.error); }
    });
  }

  function handleDiscard() {
    setArtworkDraft(initialArtwork);
    setAcquisitionDraft(initialAcquisition);
    setError(null);
  }

  function handleSave() {
    setError(null);
    const yearNum = artworkDraft.year ? parseInt(artworkDraft.year) : null;
    const priceNum = acquisitionDraft.pricePaidAmount
      ? Number.parseFloat(acquisitionDraft.pricePaidAmount) : null;

    startTransition(async () => {
      const [artworkResult, membershipResult] = await Promise.all([
        updateCollectionArtwork(entry.artwork.id, {
          title: artworkDraft.title,
          year: Number.isFinite(yearNum) ? yearNum : null,
          medium: artworkDraft.medium,
          dimensions: artworkDraft.dimensions,
          edition: artworkDraft.edition,
          description: artworkDraft.description,
        }),
        updateMembership(entry.membership.id, {
          dateAcquiredText: acquisitionDraft.dateAcquiredText,
          sourceType: acquisitionDraft.sourceType || null,
          sourceName: acquisitionDraft.sourceName,
          pricePaidAmount: Number.isFinite(priceNum) ? priceNum : null,
          pricePaidCurrency: acquisitionDraft.pricePaidCurrency,
          locationText: acquisitionDraft.locationText,
          showLocationPublicly: acquisitionDraft.showLocationPublicly,
          certificateStatement: acquisitionDraft.certificateStatement,
        }),
      ]);

      const groupResult = await assignToGroup(
        entry.membership.id,
        acquisitionDraft.groupId || null,
      );

      const firstError = artworkResult.error ?? membershipResult.error ?? groupResult.error;
      if (firstError) { setError(firstError); return; }

      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(null), 2500);
      router.refresh();
    });
  }

  const setA = (patch: Partial<typeof artworkDraft>) => setArtworkDraft(d => ({ ...d, ...patch }));
  const setQ = (patch: Partial<typeof acquisitionDraft>) => setAcquisitionDraft(d => ({ ...d, ...patch }));

  return (
    <div>
      <div className="text-xs text-[color:var(--ink3)]">
        <Link href={backHref} className="hover:text-foreground">← Collection</Link>
      </div>

      <div className="mt-3.5 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_560px] lg:gap-12">
        {/* Artwork */}
        <div className="lg:sticky lg:top-20">
          <div className="flex h-[360px] items-center justify-center bg-[#F0EEEA] p-6 sm:h-[560px] sm:p-10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={entry.artwork.url}
              alt={`${entry.artwork.title ?? "Untitled"} by ${artistName}`}
              className="block max-h-full max-w-full"
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-[color:var(--ink3)]">
            <span>{ledgerId ?? ""}</span>
            <span className="flex flex-wrap items-center gap-4">
              <a
                href={`/api/provenance/certificate?artworkId=${entry.artwork.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="border-b border-[color:var(--fg-subtle)] text-foreground hover:border-foreground"
              >
                Download certificate
              </a>
              {ledgerId && (
                <Link
                  href={`/provenance/${ledgerId}`}
                  className="border-b border-[color:var(--fg-subtle)] text-foreground hover:border-foreground"
                >
                  View the record
                </Link>
              )}
            </span>
          </div>
        </div>

        {/* Details */}
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-[28px] font-normal leading-[34px] tracking-[-0.01em]">
                {entry.artwork.title ?? "Untitled"}
              </h1>
              <div className="mt-1 text-[color:var(--ink2)]">
                {artistName}{entry.artwork.year ? `, ${entry.artwork.year}` : ""}
              </div>
            </div>
            <div className="flex shrink-0 border border-[#D6D3D1]" role="group" aria-label="Visibility">
              <button
                type="button"
                onClick={() => !isPublic || handleTogglePublic()}
                disabled={isPublicPending}
                aria-pressed={!isPublic}
                className={`h-8 px-3 text-xs ${!isPublic ? "bg-foreground text-white" : "bg-white text-[color:var(--ink2)] hover:text-foreground"}`}
              >
                Private
              </button>
              <button
                type="button"
                onClick={() => isPublic || handleTogglePublic()}
                disabled={isPublicPending}
                aria-pressed={isPublic}
                className={`h-8 px-3 text-xs ${isPublic ? "bg-foreground text-white" : "bg-white text-[color:var(--ink2)] hover:text-foreground"}`}
              >
                Public
              </button>
            </div>
          </div>

          {claim && (
            <div className="mt-[18px]">
              <ClaimStatusBanner claim={claim} artistName={artistName} />
            </div>
          )}

          <div className="mt-[18px] space-y-3">
            <div className={BOX}>
              <h2 className={BOX_H2}>Artwork details</h2>
              <label className="mb-3.5 block">
                <span className={FL}>Title</span>
                <input className={FLD} value={artworkDraft.title} onChange={e => setA({ title: e.target.value })} placeholder="Untitled" />
              </label>
              <div className="mb-3.5">
                <span className={FL}>Artist</span>
                <div className={`${FLD} flex items-center`}>
                  {artistName}
                  {entry.attributedArtist?.username && (
                    <span className="ml-2 text-xs text-[color:var(--ink3)]">· on Patronage</span>
                  )}
                </div>
              </div>
              <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className={FL}>Medium</span>
                  <input className={FLD} value={artworkDraft.medium} onChange={e => setA({ medium: e.target.value })} placeholder="Oil on canvas" />
                </label>
                <label className="block">
                  <span className={FL}>Year</span>
                  <input className={FLD} value={artworkDraft.year} onChange={e => setA({ year: e.target.value.replace(/\D/g, "") })} placeholder={String(new Date().getFullYear())} inputMode="numeric" />
                </label>
                <label className="block">
                  <span className={FL}>Dimensions</span>
                  <input className={FLD} value={artworkDraft.dimensions} onChange={e => setA({ dimensions: e.target.value })} placeholder="600 × 900 mm" />
                </label>
              </div>
              <label className="mb-3.5 block">
                <span className={FL}>Edition</span>
                <input className={FLD} value={artworkDraft.edition} onChange={e => setA({ edition: e.target.value })} placeholder="1/10 or AP or Unique" />
              </label>
              <label className="mb-3.5 block">
                <span className={FL}>Description</span>
                <textarea className={FLD_AREA} rows={2} value={artworkDraft.description} onChange={e => setA({ description: e.target.value })} onInput={autoGrow} placeholder="One-line description" />
              </label>
              <label className="block">
                <span className={FL}>Collection</span>
                <select className={FLD} value={acquisitionDraft.groupId} onChange={e => setQ({ groupId: e.target.value })}>
                  <option value="">Ungrouped</option>
                  {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </label>
            </div>

            <div className={BOX}>
              <h2 className={BOX_H2}>
                <span className="inline-flex items-center gap-1.5"><LockIcon />Acquisition</span>
                <span className={BOX_H2_NOTE}>Private. Never published.</span>
              </h2>
              <div className="mb-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={FL}>Date acquired</span>
                  <input className={FLD} value={acquisitionDraft.dateAcquiredText} onChange={e => setQ({ dateAcquiredText: e.target.value })} placeholder="March 2019" />
                </label>
                <label className="block">
                  <span className={FL}>Source name</span>
                  <input className={FLD} value={acquisitionDraft.sourceName} onChange={e => setQ({ sourceName: e.target.value })} placeholder="Bartley + Co Art Gallery" />
                </label>
              </div>
              <div className="mb-3.5">
                <span className={FL}>How you acquired it</span>
                <div className="flex flex-wrap gap-1.5">
                  {SOURCE_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={acquisitionDraft.sourceType === o.value}
                      onClick={() => setQ({ sourceType: acquisitionDraft.sourceType === o.value ? "" : o.value })}
                      className={chipCls(acquisitionDraft.sourceType === o.value)}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <span className={FL}>Price paid</span>
                  <div className="flex">
                    <select
                      aria-label="Currency"
                      className={`${FLD} w-[76px] shrink-0 border-r-0`}
                      value={acquisitionDraft.pricePaidCurrency}
                      onChange={e => setQ({ pricePaidCurrency: e.target.value })}
                    >
                      {["NZD", "AUD", "USD", "EUR", "GBP"].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <input
                      aria-label="Price paid"
                      className={FLD}
                      value={acquisitionDraft.pricePaidAmount}
                      onChange={e => setQ({ pricePaidAmount: e.target.value.replace(/[^\d.]/g, "") })}
                      inputMode="decimal"
                      placeholder="3500"
                    />
                  </div>
                </div>
                <label className="block">
                  <span className={FL}>Location</span>
                  <input className={FLD} value={acquisitionDraft.locationText} onChange={e => setQ({ locationText: e.target.value })} placeholder="Living room, Auckland" />
                </label>
              </div>
              <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-xs text-[color:var(--ink2)]">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={acquisitionDraft.showLocationPublicly}
                  onChange={e => setQ({ showLocationPublicly: e.target.checked })}
                />
                <span
                  aria-hidden="true"
                  className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center border peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${
                    acquisitionDraft.showLocationPublicly ? "border-foreground bg-foreground text-white" : "border-[#A8A29E] bg-white"
                  }`}
                >
                  {acquisitionDraft.showLocationPublicly && (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
                  )}
                </span>
                Show the city publicly when this work is public
              </label>
            </div>

            <div className={BOX}>
              <h2 className={BOX_H2}>
                Certificate statement
                <span className={BOX_H2_NOTE}>Shown on the public certificate</span>
              </h2>
              <textarea
                className={FLD_AREA}
                rows={2}
                value={acquisitionDraft.certificateStatement}
                onChange={e => setQ({ certificateStatement: e.target.value })}
                onInput={autoGrow}
                placeholder="Optional"
              />
            </div>

            <div className={BOX}>
              <h2 className={BOX_H2}>
                Source documents
                <span className={BOX_H2_NOTE}>Invoices, original certificates, receipts</span>
              </h2>
              <SourceDocsUploader artworkId={entry.artwork.id} initialDocs={sourceDocs} />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={isPending || !dirty}
              className="btn btn-primary disabled:opacity-50"
            >
              {isPending ? "Saving…" : "Save changes"}
            </button>
            <Link href={`/dashboard/collection/${entry.membership.id}/transfer`} className={BTN2}>
              Transfer this work
            </Link>
            {dirty && !isPending && (
              <button type="button" onClick={handleDiscard} className="px-2 text-sm text-[color:var(--ink3)] hover:text-foreground">
                Discard changes
              </button>
            )}
            {savedAt && <span className="text-xs text-[color:var(--brand)]">Saved.</span>}
            {error && <span className="text-xs text-[#B42318]">{error}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
