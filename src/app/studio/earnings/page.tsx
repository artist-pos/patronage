import { readOwnProfile } from "@/lib/supabase/own-profile";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

import { EarningsView } from "./EarningsView";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Earnings — Studio",
};

export default async function EarningsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view === "ledger" ? "ledger" : "overview";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const profileRow = await readOwnProfile<{
    role: string | null; username: string; stripe_connect_status: string | null; gst_registered: boolean | null; gst_number: string | null;
  }>(user.id, "role, username, stripe_connect_status, gst_registered, gst_number");

  if (!profileRow || (profileRow.role !== "artist" && profileRow.role !== "owner")) {
    redirect("/studio");
  }

  const admin = createAdminClient();

  const [
    { data: primarySales },
    { data: royaltyHolds },
    { data: supportPayments },
  ] = await Promise.all([
    admin
      .from("primary_sale_transactions")
      .select("id, artwork_id, buyer_name, sale_price_cents, patronage_commission_cents, currency, status, artist_payout_status, paid_at, created_at")
      .eq("artist_id", user.id)
      .order("created_at", { ascending: false }),
    admin
      .from("royalty_holds")
      .select("id, artwork_id, amount_cents, currency, status, paid_at, created_at")
      .eq("artist_profile_id", user.id)
      .order("created_at", { ascending: false }),
    admin
      .from("support_subscriptions")
      .select("id, amount_cents, patronage_commission_cents, currency, tier_type, status, supporter_name, supporter_email, started_at, created_at")
      .eq("recipient_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  // Fetch artwork titles for all referenced artworks in parallel
  const artworkIds = Array.from(new Set([
    ...(primarySales ?? []).map((r) => r.artwork_id),
    ...(royaltyHolds ?? []).map((r) => r.artwork_id),
  ]));

  const { data: artworks } = artworkIds.length > 0
    ? await admin.from("artworks").select("id, title, caption, ledger_id").in("id", artworkIds)
    : { data: [] };

  const artworkLabel = (id: string) => {
    const a = (artworks ?? []).find((w) => w.id === id);
    return a?.title ?? a?.caption ?? "Untitled";
  };

  // Compute summary numbers
  const paidPrimary = (primarySales ?? []).filter((r) => r.status === "paid");
  const paidRoyalties = (royaltyHolds ?? []).filter((r) => r.status === "paid");
  const paidSupport = (supportPayments ?? []).filter(
    (r) => r.status === "one_off_paid" || r.status === "active",
  );

  const primaryEarningsCents = paidPrimary.reduce(
    (sum, r) => sum + (r.sale_price_cents - r.patronage_commission_cents),
    0,
  );
  const royaltyEarningsCents = paidRoyalties.reduce((sum, r) => sum + r.amount_cents, 0);
  const supportEarningsCents = paidSupport.reduce(
    (sum, r) => sum + (r.amount_cents - r.patronage_commission_cents),
    0,
  );
  const totalEarningsCents = primaryEarningsCents + royaltyEarningsCents + supportEarningsCents;

  const pendingPayoutCents = (primarySales ?? [])
    .filter((r) => r.status === "paid" && r.artist_payout_status === "owed")
    .reduce((sum, r) => sum + (r.sale_price_cents - r.patronage_commission_cents), 0);

  const activeSubscriptions = (supportPayments ?? []).filter((r) => r.status === "active");
  const recurringMonthlyNetCents = activeSubscriptions
    .filter((r) => r.tier_type === "recurring")
    .reduce((sum, r) => sum + (r.amount_cents - r.patronage_commission_cents), 0);



  const artworkTitles: Record<string, string> = {};
  const artworkLedgerIds: Record<string, string> = {};
  for (const id of artworkIds) {
    artworkTitles[id] = artworkLabel(id);
    const lid = (artworks ?? []).find((w) => w.id === id)?.ledger_id;
    if (lid) artworkLedgerIds[id] = lid;
  }

  return (
    <EarningsView
      userId={user.id}
      stripeConnectStatus={profileRow.stripe_connect_status ?? null}
      gstRegistered={(profileRow as { gst_registered?: boolean } | null)?.gst_registered ?? false}
      gstNumber={(profileRow as { gst_number?: string | null } | null)?.gst_number ?? null}
      primarySales={primarySales ?? []}
      royaltyHolds={royaltyHolds ?? []}
      supportPayments={supportPayments ?? []}
      artworkTitles={artworkTitles}
      artworkLedgerIds={artworkLedgerIds}
      view={view}
      totalEarningsCents={totalEarningsCents}
      pendingPayoutCents={pendingPayoutCents}
      recurringMonthlyNetCents={recurringMonthlyNetCents}
      recurringCount={activeSubscriptions.filter((r) => r.tier_type === "recurring").length}
    />
  );
}