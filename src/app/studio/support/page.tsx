import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { SupportTiersManager } from "@/components/profile/SupportTiersManager";
import type { Metadata } from "next";
import type { SupportTier } from "@/types/database";

export const metadata: Metadata = { title: "Support — Studio" };

export default async function StudioSupportPage() {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("stripe_connect_status")
    .eq("id", user.id)
    .single();

  const { data: tiersData } = await supabase
    .from("support_tiers")
    .select("*")
    .eq("profile_id", user.id)
    .order("sort_order", { ascending: true });

  const initialTiers = (tiersData ?? []) as SupportTier[];

  const example = initialTiers.find((t) => t.is_active) ?? initialTiers[0] ?? null;
  const exPrice = example ? Number(example.price) : 15;
  const exRecurring = example ? example.tier_type === "recurring" : true;
  const money = (n: number) => `$${n.toFixed(2)}`;

  return (
    <div>
      <div className="mb-6">
        <p className="text-[13px] text-[color:var(--ink3)]">People</p>
        <h2 className="mt-1 text-[28px] font-normal leading-[34px] tracking-[-0.01em] sm:text-[32px] sm:leading-[38px]">Supporters</h2>
        <p className="mt-1.5 max-w-[620px] text-[15px] leading-[23px] text-[#57534E]">Shown on your profile as “Ways to support me”.</p>
      </div>
      {profileRow?.stripe_connect_status !== "enabled" && (
        <div className="mb-6 flex flex-col gap-3 border-l-2 border-[#a45a06] bg-[#FBF4EA] px-4 py-3 text-[14px] leading-5 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <b className="font-medium">Connect Stripe to publish your tiers.</b>{" "}
            They show on your profile, but supporters can’t pay until your bank account is connected.
          </span>
          <Link href="/studio/connect" className="btn btn-outline shrink-0">Connect payouts</Link>
        </div>
      )}
      <SupportTiersManager initialTiers={initialTiers} />

      <h3 className="mb-3.5 mt-10 border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">What a supporter pays, and what you receive</h3>
      <div className="max-w-[420px] border border-border bg-white p-4">
        <p className="text-[15px]">{example ? example.title : "Studio Pass"} · ${exPrice.toLocaleString("en-NZ")}{exRecurring ? " a month" : ""}</p>
        <dl className="mt-2.5 grid grid-cols-[1fr_auto] gap-y-1.5 text-[13px] text-[color:var(--ink3)]">
          <dt>Listing price</dt><dd className="text-right text-foreground">{money(exPrice)}</dd>
          <dt>Patronage commission (10%)</dt><dd className="text-right text-foreground">−{money(exPrice * 0.1)}</dd>
          <dt className="border-t border-foreground pt-1.5 text-foreground">You receive</dt><dd className="border-t border-foreground pt-1.5 text-right text-foreground">{money(exPrice * 0.9)}</dd>
        </dl>
      </div>
    </div>
  );
}