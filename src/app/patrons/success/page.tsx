import { SuccessLayout } from "@/components/commerce/SuccessLayout";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatCents } from "@/lib/commerce-fee";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Support confirmed",
  // Post-checkout receipt, one per ?session_id=.
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ session_id?: string }>;
}

export default async function SupportSuccessPage({ searchParams }: Props) {
  const sp = await searchParams;
  const sessionId = sp.session_id ?? null;

  let summary: {
    artistName: string;
    artistUsername: string | null;
    isRecurring: boolean;
    pricePaidLabel: string;
    paid: boolean;
    avatarUrl: string | null;
    bannerUrl: string | null;
  } | null = null;

  if (sessionId) {
    const admin = createAdminClient();
    const { data: sub } = await admin
      .from("support_subscriptions")
      .select("recipient_id, status, tier_type, buyer_paid_total_cents, currency")
      .eq("stripe_session_id", sessionId)
      .maybeSingle();

    if (sub) {
      const { data: artist } = await admin
        .from("profiles")
        .select("full_name, username, avatar_url, featured_image_url")
        .eq("id", sub.recipient_id)
        .maybeSingle();
      summary = {
        artistName: artist?.full_name ?? artist?.username ?? "the artist",
        artistUsername: artist?.username ?? null,
        isRecurring: sub.tier_type === "recurring",
        pricePaidLabel: formatCents(sub.buyer_paid_total_cents, sub.currency),
        paid: sub.status === "active" || sub.status === "one_off_paid",
        avatarUrl: artist?.avatar_url ?? null,
        bannerUrl: artist?.featured_image_url ?? null,
      };
    }
  }

  const S = summary;
  return (
    <SuccessLayout
      status={S?.paid === false ? "Payment received" : "Thank you"}
      confirming={S?.paid === false}
      title={
        S
          ? S.isRecurring
            ? `You’re now supporting ${S.artistName}`
            : `Thanks for supporting ${S.artistName}`
          : "Thanks for your support"
      }
      byline={S ? `${S.pricePaidLabel}${S.isRecurring ? " / month" : ""}` : null}
      waitText="We’re still confirming your payment with Stripe. Refresh in a moment to see the live status."
      imageUrl={S?.bannerUrl}
      actions={[
        ...(S?.artistUsername ? [{ href: `/${S.artistUsername}`, label: `Back to ${S.artistName}’s profile` }] : []),
        { href: "/dashboard?tab=subscriptions", label: S?.isRecurring ? "Manage your subscriptions" : "View your support history" },
      ]}
    >
      {S && (
        <div className="mt-6 flex items-center gap-3.5 border border-[#E7E5E4] bg-white px-4 py-3.5">
          {S.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={S.avatarUrl} alt="" className="block h-14 w-14 object-cover" />
          ) : (
            <span className="flex h-14 w-14 items-center justify-center bg-[#F0EEEA] text-xl">{S.artistName.charAt(0).toUpperCase()}</span>
          )}
          <div>
            <div>{S.artistName}</div>
            <div className="text-[13px] text-[#57534E]">{S.isRecurring ? `${S.pricePaidLabel} a month` : `${S.pricePaidLabel} · once`}</div>
          </div>
        </div>
      )}
    </SuccessLayout>
  );
}