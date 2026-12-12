import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { CLAIM_LAB, CLAIM_PRIMARY, CLAIM_SECONDARY, ClaimNotice, ClaimQuestions, ClaimShell } from "@/components/claim/ClaimLayout";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { claimListing } from "./actions";
import { TrackClaimOpen } from "./TrackClaimOpen";
import { getOrCreateShadowClaimToken, unclaimedShadowPartner } from "@/lib/shadow-claims";
import { formatFunding } from "@/components/opportunities/OpportunityCard";
import { StructuredDescription } from "@/components/opportunities/DescriptionAccordion";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

interface Props {
  params: Promise<{ token: string }>;
}

export default async function ClaimListingPage({ params }: Props) {
  const { token } = await params;
  const admin = createAdminClient();

  const { data: opp } = await admin
    .from("opportunities")
    .select(`
      id, title, organiser, type, country, city,
      featured_image_url, slug,
      deadline, opens_at,
      funding_range, funding_amount,
      entry_fee, entry_fee_currency, entry_fee_local,
      description, caption, full_description,
      sub_categories, career_stage,
      artist_payment_type, travel_support, travel_support_details,
      grant_type, recipients_count,
      status, profile_id, claim_token_expires_at,
      organiser_profile_id, claim_email, claim_invite_email, claim_contact_name
    `)
    .eq("claim_token", token)
    .single();

  if (!opp) notFound();

  // One organisation, one account. If the organiser already has an unclaimed
  // account, claiming this listing means claiming that account, so its
  // followers and other listings come too, rather than starting a second one.
  if (!opp.profile_id) {
    const shadow = await unclaimedShadowPartner(admin, opp.organiser_profile_id);
    if (shadow) {
      const claim = await getOrCreateShadowClaimToken(admin, shadow.id, {
        email: opp.claim_invite_email ?? opp.claim_email,
        name: opp.claim_contact_name,
      });
      if (claim) redirect(`/claim/${claim.token}`);
    }
  }

  const isExpired = opp.claim_token_expires_at
    ? new Date(opp.claim_token_expires_at) < new Date()
    : false;

  if (isExpired) {
    return (
      <ClaimNotice label="Link expired">
        This claim link expired after 14 days. Please contact{" "}
        <a href="mailto:hello@patronage.nz" className="border-b border-[color:var(--fg-subtle)] text-foreground">hello@patronage.nz</a>{" "}
        to request a new one.
      </ClaimNotice>
    );
  }

  if (opp.profile_id) {
    return (
      <ClaimNotice label="Already claimed" link={{ href: "/auth/login", label: "Sign in" }}>
        This listing has already been claimed by an organisation.
      </ClaimNotice>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Admins previewing a link from /admin/opportunities must not move the
  // listing's state — no auto-claim, and no open recorded further down.
  let isAdminPreview = false;

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    isAdminPreview = profile?.role === "admin" || profile?.role === "owner";

    if (!isAdminPreview && profile?.role !== "partner") {
      return (
        <ClaimNotice label="Wrong account type">
          This link is for partner organisations. Please contact{" "}
          <a href="mailto:hello@patronage.nz" className="border-b border-[color:var(--fg-subtle)] text-foreground">hello@patronage.nz</a>{" "}
          if you need help.
        </ClaimNotice>
      );
    }

    if (!isAdminPreview) {
      const result = await claimListing(token, user.id);
      if ("error" in result) {
        return <ClaimNotice label="Something went wrong">{result.error}</ClaimNotice>;
      }

      redirect(`/partner/opportunities/${result.id}/edit`);
    }
  }

  const claimPath = `/claim-listing/${token}`;
  const signupHref = `/auth/signup?role=partner&next=${encodeURIComponent(claimPath)}`;
  const signinHref = `/auth/login?next=${encodeURIComponent(claimPath)}`;

  // Derived display values
  const fundingLabel =
    opp.funding_range?.trim() ||
    (opp.funding_amount != null ? formatFunding(opp.funding_amount) : null);

  const deadline = opp.deadline
    ? new Date(opp.deadline + "T00:00:00").toLocaleDateString("en-NZ", {
        day: "numeric", month: "long", year: "numeric",
      })
    : null;

  const opensAt = opp.opens_at
    ? new Date(opp.opens_at + "T00:00:00").toLocaleDateString("en-NZ", {
        day: "numeric", month: "long", year: "numeric",
      })
    : null;

  const rawLocation = opp.city ? `${opp.city}, ${opp.country}` : opp.country;
  const location = rawLocation === "Global" ? "Open to all countries" : rawLocation;

  const bodyText = opp.caption ?? opp.description ?? opp.full_description ?? null;
  const hasExpandedDesc = opp.full_description && opp.full_description !== bodyText;


  const discs = opp.sub_categories ?? [];
  const entryFee =
    opp.entry_fee == null
      ? null
      : opp.entry_fee === 0
        ? "Free"
        : opp.entry_fee_currency && opp.entry_fee_local != null
          ? `NZD ~${Math.round(opp.entry_fee)} (${opp.entry_fee_currency} ${opp.entry_fee_local})`
          : `NZD ${opp.entry_fee}`;
  const rows: [string, string | null][] = [
    ["Deadline", deadline],
    ["Opens", opensAt],
    ["Location", location],
    ["Funding", fundingLabel],
    ["Entry fee", entryFee],
    ["Artist payment", opp.artist_payment_type ?? null],
    ["Travel support", opp.travel_support == null ? null : `${opp.travel_support ? "Yes" : "No"}${opp.travel_support && opp.travel_support_details ? `, ${opp.travel_support_details}` : ""}`],
    ["Disciplines", discs.length ? (discs.length > 6 ? `${discs.slice(0, 6).join(", ")} and ${discs.length - 6} more` : discs.join(", ")) : null],
  ];

  return (
    <>
      {isAdminPreview ? (
        <p className="mx-auto mt-6 max-w-[1240px] border-l-2 border-[#a45a06] bg-[#FBF4EA] px-3.5 py-2.5 text-xs text-[color:var(--ink2)] sm:mx-6 lg:mx-auto">
          Admin preview. This visit isn&rsquo;t counted as an open and nothing has been claimed. This is what the organisation sees.
        </p>
      ) : (
        <TrackClaimOpen token={token} />
      )}
      <ClaimShell
        eyebrow="Claim your listing"
        title={`${opp.organiser || "Your organisation"}, this is your listing on Patronage`}
        intro={<p>Claim it to edit details, update the deadline, and see engagement data. The listing stays live either way.</p>}
        aside={
          <div className="border border-[#E7E5E4] bg-white">
            {opp.featured_image_url && (
              <div className="flex h-[180px] items-center justify-center border-b border-[#E7E5E4] bg-[#F5F5F4]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={opp.featured_image_url} alt={opp.title} className="block max-h-[150px] max-w-[80%] object-contain" />
              </div>
            )}
            <div className="p-5">
              <div className={CLAIM_LAB}>The listing</div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {[opp.type, opp.country, opp.grant_type, opp.recipients_count != null ? `${opp.recipients_count} recipient${opp.recipients_count !== 1 ? "s" : ""}` : null]
                  .filter(Boolean)
                  .map((t) => (
                    <span key={t as string} className="inline-flex h-[30px] items-center border border-[#D6D3D1] bg-white px-2.5 text-[13px]">{t}</span>
                  ))}
              </div>
              <div className="mt-3 text-[22px] leading-7">{opp.title}</div>
              {opp.organiser && <div className="text-[13px] text-[color:var(--ink3)]">{opp.organiser}</div>}
              <dl className="mt-4 grid grid-cols-[120px_1fr] border-t border-foreground">
                {rows.filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="border-b border-[#E7E5E4] py-2.5 text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">{k}</dt>
                    <dd className="border-b border-[#E7E5E4] py-2.5 text-sm">{v}</dd>
                  </div>
                ))}
              </dl>
              {bodyText && (
                <details className="group mt-4">
                  <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] text-[color:var(--ink3)] hover:text-foreground">
                    <span className="group-open:hidden">Read the description ↓</span>
                    <span className="hidden group-open:inline">Hide the description ↑</span>
                  </summary>
                  <div className="mt-3 space-y-3">
                    <StructuredDescription text={bodyText} />
                    {hasExpandedDesc && <StructuredDescription text={opp.full_description!} />}
                  </div>
                </details>
              )}
            </div>
          </div>
        }
      >
        <div className="mt-[26px] flex flex-wrap gap-2">
          <Link href={signupHref} className={CLAIM_PRIMARY}>Claim listing</Link>
          <Link href={signinHref} className={CLAIM_SECONDARY}>Sign in</Link>
        </div>
        <ClaimQuestions />
      </ClaimShell>
    </>
  );
}