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

export default async function SaleSuccessPage({ searchParams }: Props) {
  const sp = await searchParams;
  const sessionId = sp.session_id ?? null;

  let summary: {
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
    const { data: sale } = await admin
      .from("primary_sale_transactions")
      .select("artwork_id, artist_id, status, buyer_paid_total_cents, currency, buyer_email")
      .eq("stripe_session_id", sessionId)
      .maybeSingle();

    if (sale) {
      const [{ data: artwork }, { data: artist }, { data: link }] = await Promise.all([
        admin
          .from("artworks")
          .select("title, ledger_id, url")
          .eq("id", sale.artwork_id)
          .maybeSingle(),
        admin
          .from("profiles")
          .select("full_name, username")
          .eq("id", sale.artist_id)
          .maybeSingle(),
        admin
          .from("provenance_links")
          .select("claim_token")
          .eq("artwork_id", sale.artwork_id)
          .eq("patron_email", sale.buyer_email)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      summary = {
        workTitle: artwork?.title ?? "Untitled",
        artistName: artist?.full_name ?? artist?.username ?? "the artist",
        paid: sale.status === "paid",
        pricePaidLabel: formatCents(sale.buyer_paid_total_cents, sale.currency),
        ledgerId: artwork?.ledger_id ?? null,
        claimUrl: link?.claim_token ? `/claim/${link.claim_token}` : null,
        imageUrl: artwork?.url ?? null,
      };
    }
  }

  const S = summary;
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
      {S?.paid && <p className="mt-6 text-base leading-6">The ownership ledger has been updated. Your certificate of authenticity is on its way.</p>}
    </SuccessLayout>
  );
}