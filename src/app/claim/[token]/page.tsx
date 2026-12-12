import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimEntity } from "./actions";
import { ShadowClaimForm } from "./ShadowClaimForm";
import { isShadowEmail } from "@/lib/shadow";
import { CLAIM_LAB, CLAIM_PRIMARY, CLAIM_SECONDARY, ClaimNotice, ClaimQuestions, ClaimShell } from "@/components/claim/ClaimLayout";

interface Props {
  params: Promise<{ token: string }>;
}

export default async function ClaimPage({ params }: Props) {
  const { token } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();

  // ── Entity claim (partner/artist profile) ────────────────────────────────
  const { data: entityToken } = await admin
    .from("claim_tokens")
    .select("*")
    .eq("token", token)
    .maybeSingle();

  if (entityToken) {
    const isExpired =
      entityToken.status === "expired" ||
      (entityToken.expires_at && new Date(entityToken.expires_at) < new Date());

    if (isExpired) {
      return (
        <ClaimNotice label="Link expired">
          This claim link has expired. Contact <a href="mailto:hello@patronage.nz" className="border-b border-[color:var(--fg-subtle)] text-foreground">hello@patronage.nz</a> to request a new one.
        </ClaimNotice>
      );
    }

    if (entityToken.status === "claimed") {
      return (
        <ClaimNotice label="Already claimed" link={{ href: "/auth/login", label: "Sign in" }}>
          This profile has already been claimed.
        </ClaimNotice>
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("id, full_name, username, role, account_status, org_category, region_id, regions(name), avatar_url, featured_image_url, banner_focus_y, bio")
      .eq("id", entityToken.entity_id)
      .single();

    // Profiles made by admin are owned by a placeholder login. Those are
    // claimed by choosing an email and password, not by signing up separately.
    const { data: shadowAuth } =
      profile?.account_status === "shadow"
        ? await admin.auth.admin.getUserById(entityToken.entity_id)
        : { data: null };
    const isPlaceholder = isShadowEmail(shadowAuth?.user?.email);

    let opportunityCount = 0;
    if (entityToken.entity_type === "partner" && profile) {
      const { count } = await admin
        .from("opportunities")
        .select("*", { count: "exact", head: true })
        // Listings it posted, and listings linked to it as organiser — both
        // become its own once claimed.
        .or(`profile_id.eq.${profile.id},organiser_profile_id.eq.${profile.id}`);
      opportunityCount = count ?? 0;
    }

    // A regional arts org anchors its region's page, so the artists already
    // working there are attached to it before it is claimed. Show that.
    let regionArtistCount = 0;
    const regionRel = profile?.regions as { name: string } | { name: string }[] | null | undefined;
    const regionName = Array.isArray(regionRel) ? regionRel[0]?.name : regionRel?.name;
    if (
      entityToken.entity_type === "partner" &&
      profile?.org_category === "regional_arts_org" &&
      profile.region_id
    ) {
      const { count } = await admin
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("region_id", profile.region_id)
        .eq("is_active", true)
        .in("role", ["artist", "owner"]);
      regionArtistCount = count ?? 0;
    }

    const entityLabel = profile?.full_name ?? entityToken.recipient_name ?? "your organisation";
    const entityTypeLabel = entityToken.entity_type === "partner" ? "organisation" : "artist profile";

    const { data: { user } } = await supabase.auth.getUser();

    if (user && isPlaceholder) {
      return (
        <ClaimNotice label="Sign out to claim this profile">
            {entityLabel} is claimed by choosing the email and password it will sign in with, so this link
            needs to be opened while signed out. If you would rather attach it to your existing account,
            email{" "}
            <a href="mailto:hello@patronage.nz" className="border-b border-[color:var(--fg-subtle)] text-foreground">hello@patronage.nz</a>.
        </ClaimNotice>
      );
    }

    if (user) {
      const { data: userProfile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      const expectedRole = entityToken.entity_type === "partner" ? "partner" : "artist";
      if (userProfile?.role !== expectedRole && userProfile?.role !== "admin" && userProfile?.role !== "owner") {
        return (
          <ClaimNotice label="Wrong account type">
              This link is for a {entityToken.entity_type} account. Your account is a <strong>{userProfile?.role}</strong> account.
              Contact{" "}
              <a href="mailto:hello@patronage.nz" className="border-b border-[color:var(--fg-subtle)] text-foreground">hello@patronage.nz</a>{" "}
              for help.
          </ClaimNotice>
        );
      }

      const result = await claimEntity(token, user.id);
      if (result.error) {
        return <ClaimNotice label="Something went wrong">{result.error}</ClaimNotice>;
      }
      redirect(result.redirectTo ?? "/dashboard");
    }

    const claimPath = `/claim/${token}`;
    const signupHref = `/auth/signup?role=${entityToken.entity_type}&next=${encodeURIComponent(claimPath)}`;
    const signinHref = `/auth/login?next=${encodeURIComponent(claimPath)}`;

    const isPartner = entityToken.entity_type === "partner";
    const happens = isPartner
      ? [
          `You take ownership of the ${entityLabel} listing on Patronage`,
          "Edit your organisation description, logo, and contact details",
          "Manage your opportunity listings and applications",
        ]
      : [
          "You take ownership of this artist profile",
          "Edit your bio, portfolio, and contact details",
          "Connect with grants, residencies, and commissions",
        ];

    return (
      <ClaimShell
        eyebrow={isPartner ? "Claim your organisation" : "Claim your profile"}
        title={`${entityLabel} is on Patronage`}
        intro={
          <>
            <p>
              {isPartner
                ? `Patronage has made a profile for your organisation${opportunityCount > 0 ? `, with ${opportunityCount} opportunity listing${opportunityCount !== 1 ? "s" : ""} already attached` : ""}. Claim it to manage it and connect with NZ artists.`
                : "Patronage has made an artist profile for you. Claim it to take ownership and complete your profile."}
            </p>
            {regionArtistCount > 0 && regionName && (
              <p className="mt-2">
                {regionArtistCount} artist{regionArtistCount !== 1 ? "s" : ""} in {regionName} {regionArtistCount !== 1 ? "are" : "is"} already on Patronage and appear on your region&apos;s page.
              </p>
            )}
          </>
        }
        aside={
          <div className="border border-[#E7E5E4] bg-white">
            <div className={`${CLAIM_LAB} px-5 pt-4`}>You are claiming</div>
            <div className="mt-3 h-[110px] w-full overflow-hidden bg-[#E7E5E4]">
              {profile?.featured_image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.featured_image_url}
                  alt=""
                  className="h-full w-full object-cover"
                  style={{ objectPosition: `center ${profile.banner_focus_y ?? 50}%` }}
                />
              )}
            </div>
            <div className="px-5 pb-5">
              <div className="-mt-7 flex items-start gap-3.5">
                <span className="flex h-14 w-14 flex-none items-center justify-center overflow-hidden border border-[#E7E5E4] bg-white text-xl">
                  {profile?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    entityLabel.charAt(0).toUpperCase()
                  )}
                </span>
                <div className="min-w-0 pt-[34px]">
                  <div className="truncate text-[19px] leading-6">{entityLabel}</div>
                  <div className="text-[13px] text-[color:var(--ink3)]">{isPartner ? "Organisation" : "Artist"} on Patronage</div>
                </div>
              </div>
              {profile?.bio && (
                <p className="mt-3.5 line-clamp-3 text-sm leading-[21px] text-[color:var(--ink2)]">{profile.bio}</p>
              )}
              {isPartner && opportunityCount > 0 && (
                <p className="mt-3 text-sm text-[color:var(--ink3)]">
                  {opportunityCount} listing{opportunityCount !== 1 ? "s" : ""} come with it
                </p>
              )}
              {profile?.username && (
                <Link
                  href={`/${profile.username}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3.5 inline-block border-b border-[color:var(--fg-subtle)] text-sm hover:border-foreground"
                >
                  View the full profile
                </Link>
              )}
            </div>
          </div>
        }
      >
        <div className="mt-7 max-w-[440px]">
          {isPlaceholder ? (
            <ShadowClaimForm token={token} defaultEmail={entityToken.recipient_email ?? ""} label={entityLabel} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Link href={signupHref} className={CLAIM_PRIMARY}>Claim {entityTypeLabel}</Link>
              <Link href={signinHref} className={CLAIM_SECONDARY}>Sign in</Link>
            </div>
          )}
          <ClaimQuestions />
        </div>

        <div className={`${CLAIM_LAB} mb-2.5 mt-9`}>What happens when you claim</div>
        <ul className="border-t border-[#E7E5E4]">
          {happens.map((h) => (
            <li key={h} className="border-b border-[#E7E5E4] py-2 text-sm text-[color:var(--ink2)]">{h}</li>
          ))}
        </ul>
      </ClaimShell>
    );
  }
  // ── Provenance link claim (artwork collection) ────────────────────────────

  // Look up provenance link by claim token
  const { data: link } = await admin
    .from("provenance_links")
    .select("id, artwork_id, artist_id, patron_id, patron_email, status")
    .eq("claim_token", token)
    .single();

  if (!link) notFound();

  // Fetch artwork + artist for display
  const [{ data: artwork }, { data: artistProfile }] = await Promise.all([
    admin.from("artworks").select("url, caption, collection_label").eq("id", link.artwork_id).single(),
    admin.from("profiles").select("full_name, username").eq("id", link.artist_id).single(),
  ]);

  if (!artwork) notFound();

  const artistName = artistProfile?.full_name ?? artistProfile?.username ?? "An artist";
  const workTitle = artwork.caption ?? "Untitled";

  // Check if already processed
  if (link.status === "verified") {
    return (
      <ClaimNotice label="Already claimed" link={{ href: "/", label: "Go to Patronage" }}>
        This artwork has already been verified in a collection.
      </ClaimNotice>
    );
  }

  // Check if user is logged in
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    // Process the claim — update the provenance link and ensure the work is
    // visible in the buyer's collection dashboard.
    await admin
      .from("provenance_links")
      .update({ patron_id: user.id, patron_email: null, status: "pending" })
      .eq("id", link.id);

    // Upsert collection_membership so the work shows up immediately. Uses
    // ignoreDuplicates so re-claiming (e.g. signing in on a second device)
    // is a no-op rather than an error.
    const { data: lastPosition } = await admin
      .from("collection_membership")
      .select("position")
      .eq("holder_id", user.id)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    await admin.from("collection_membership").upsert(
      {
        holder_id: user.id,
        artwork_id: link.artwork_id,
        position: (lastPosition?.position ?? -1) + 1,
        source_type: "directly_from_artist",
      },
      { onConflict: "holder_id,artwork_id", ignoreDuplicates: true },
    );

    redirect("/dashboard/collection");
  }

  // Not logged in — show claim landing page
  const claimPath = `/claim/${token}`;

  return (
    <ClaimShell
      eyebrow="A work for your collection"
      title={`${artistName} has added this work to your collection on Patronage`}
      intro={<p>Create a free account or sign in to confirm this work is in your collection and have it displayed on your profile.</p>}
      aside={
        <div className="border border-[#E7E5E4] bg-white">
          <div className="flex h-[320px] items-center justify-center bg-[#F0EEEA] p-6 sm:h-[420px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={artwork.url} alt={workTitle} className="block max-h-full max-w-full" />
          </div>
          <div className="px-[18px] pb-4 pt-3.5">
            <div className="text-[13px] text-[color:var(--ink3)]">{artwork.collection_label ?? "In collection"}</div>
            <div className="text-[17px]">{workTitle}</div>
            <div className="text-[13px] text-[color:var(--ink3)]">by {artistName}</div>
          </div>
        </div>
      }
    >
      <div className="mt-[26px] flex flex-wrap gap-2">
        <Link href={`/auth/signup?next=${encodeURIComponent(claimPath)}`} className={CLAIM_PRIMARY}>Create account</Link>
        <Link href={`/auth/login?next=${encodeURIComponent(claimPath)}`} className={CLAIM_SECONDARY}>Sign in</Link>
      </div>
    </ClaimShell>
  );
}