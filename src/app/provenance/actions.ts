"use server";

import { getLedgerByLedgerId } from "@/lib/provenance";
import { getTrustTier, TRUST_TIER_LABELS } from "@/lib/trust-tier";

export interface RecordSummary {
  ledgerId: string;
  title: string;
  artist: string;
  year: number | null;
  imageUrl: string;
  tier: string | null;
}

/** Looks a record up by its ID for the lookup page's in-place answer. Public data only. */
// public: anyone can look up a record by its ID; only public fields come back.
export async function lookupRecord(ledgerId: string): Promise<RecordSummary | null> {
  const id = ledgerId.trim().toUpperCase();
  if (!/^PTRN-\d{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(id)) return null;
  const data = await getLedgerByLedgerId(id);
  if (!data) return null;
  const tier = await getTrustTier(data.artwork.id);
  return {
    ledgerId: id,
    title: data.artwork.title ?? data.artwork.caption ?? "Untitled",
    artist: data.artist.full_name ?? data.artist.username,
    year: data.artwork.year,
    imageUrl: data.artwork.url,
    tier: tier ? TRUST_TIER_LABELS[tier].label : null,
  };
}
