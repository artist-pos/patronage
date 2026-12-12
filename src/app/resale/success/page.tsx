import { SuccessLayout } from "@/components/commerce/SuccessLayout";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCents } from "@/lib/commerce-fee";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Payment received",
};

interface Props {
  searchParams: Promise<{ session_id?: string }>;
}

export default async function ResaleSuccessPage({ searchParams }: Props) {
  const sp = await searchParams;
  const sessionId = sp.session_id ?? null;

  // Look up the resale row by Stripe session id. Webhook may take a moment
  // to process — surface a polite "still confirming" state if it isn't paid
  // yet rather than 500.
  let resaleSummary: {
    artworkId: string;
    sellerId: string;
    workTitle: string;
    artistName: string;
    paid: boolean;
    pricePaidLabel: string;
    ledgerId: string | null;
    claimUrl: string | null;
    imageUrl: string | null;
  } | null = null;

  if (sessionId) {
    const admin = createAdminClient();
    const { data: resale } = await admin
      .from("resale_transactions")
      .select("artwork_id, seller_id, status, buyer_paid_total_cents, currency, buyer_email")
      .eq("stripe_session_id", sessionId)
      .maybeSingle();

    if (resale) {
      const [{ data: artwork }, { data: linkRow }] = await Promise.all([
        admin
          .from("artworks")
          .select("title, ledger_id, url, attributed_artist_text, attributed_artist_id")
          .eq("id", resale.artwork_id)
          .maybeSingle(),
        admin
          .from("provenance_links")
          .select("claim_token")
          .eq("artwork_id", resale.artwork_id)
          .eq("patron_email", resale.buyer_email)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      let artistName = artwork?.attributed_artist_text ?? "the artist";
      if (artwork?.attributed_artist_id) {
        const { data: artistProfile } = await admin
          .from("profiles")
          .select("full_name, username")
          .eq("id", artwork.attributed_artist_id)
          .maybeSingle();
        if (artistProfile) {
          artistName = artistProfile.full_name ?? artistProfile.username ?? artistName;
        }
      }

      resaleSummary = {
        artworkId: resale.artwork_id,
        sellerId: resale.seller_id,
        workTitle: artwork?.title ?? "Untitled",
        artistName,
        paid: resale.status === "paid",
        pricePaidLabel: formatCents(resale.buyer_paid_total_cents, resale.currency),
        ledgerId: artwork?.ledger_id ?? null,
        claimUrl: linkRow?.claim_token ? `/claim/${linkRow.claim_token}` : null,
        imageUrl: artwork?.url ?? null,
      };
    }
  }

  const S = resaleSummary;
  return (
    <SuccessLayout
      status="Payment received"
      confirming={S?.paid === false}
      title={S ? `Thanks — ${S.workTitle} is yours` : "Thanks for your payment"}
      byline={S ? `by ${S.artistName} · ${S.pricePaidLabel}` : null}
      waitText="We’re still confirming your payment with Stripe. Refresh in a moment to see your provenance details."
      imageUrl={S?.imageUrl}
      imageAlt={S ? `${S.workTitle} by ${S.artistName}` : ""}
      actions={
        S?.paid
          ? [
              ...(S.ledgerId ? [{ href: `/provenance/${S.ledgerId}`, label: "View provenance" }] : []),
              ...(S.claimUrl ? [{ href: S.claimUrl, label: "Claim your Patronage account" }] : []),
            ]
          : []
      }
    >
      {S?.paid && <p className="mt-6 text-base leading-6">Your certificate of authenticity has been emailed to you. The ownership ledger has been updated.</p>}
    </SuccessLayout>
  );
}