import Link from "next/link";
import { Globe, Instagram } from "lucide-react";
import { MessageButton } from "@/components/profile/MessageButton";
import { PartnerEnquireButton, PartnerClaimPrompt } from "@/components/profile/PartnerEnquireButton";
import { FollowButton } from "@/components/profile/FollowButton";
import { TrackedLink } from "@/components/profile/TrackedLink";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import { getBannerGradient } from "@/lib/defaults";
import { ALL_NZ_LABEL } from "@/lib/all-nz";

/** Back link pinned to a profile cover's top-left: white text with a soft
 *  shadow, over COVER_SCRIM, so it reads on any photo without a box. */
export const COVER_BACK_LINK =
  "t-section-label absolute top-4 z-10 !text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.55)] transition-opacity hover:opacity-75 sm:top-5";

/** Faint dark fade along the top of a cover, behind the back link. */
export const COVER_SCRIM =
  "pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent";
import { ArtistCard } from "@/components/artists/ArtistCard";
import { SaveButton } from "@/components/opportunities/SaveButton";
import { OwnerViewToggle } from "@/components/profile/OwnerViewToggle";
import type { Profile, Opportunity, ProfileWithImage } from "@/types/database";
import { affiliationYears, rosterHeading, type OrgRoster } from "@/lib/affiliations";

// ── v2 partner + patron profiles (brief: design_handoff_partner_patron_profiles)
// Partner = credibility page: cover w/ logo, trust stats, active + past rounds,
// commissioned artists. Patron = donor wall: cover w/ big name, following grid,
// collected works — no dollar amounts anywhere.

const ICON_BTN = "flex h-9 w-9 shrink-0 items-center justify-center border border-border text-[color:var(--fg-muted)] transition-colors hover:border-foreground hover:text-foreground";
const BADGE_GREEN = "bg-[#E1F5EE] px-[7px] py-[3px] text-[9px] font-semibold uppercase tracking-[0.1em] text-[#085041]";
const INNER = "mx-auto max-w-[1280px] px-5 sm:px-12";

export interface ArtistTileData {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  medium?: string[] | null;
}

type ProfileForView = Profile & {
  city?: string | null;
  organisation_type?: string | null;
  donation_enabled?: boolean;
  donation_url?: string | null;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function IconLinks({ profile, hideLocation = false }: { profile: ProfileForView; hideLocation?: boolean }) {
  return (
    <>
      {profile.website_url && (
        <TrackedLink
          href={profile.website_url}
          profileId={profile.id}
          username={profile.username}
          eventType="website_click"
          className={ICON_BTN}
        >
          <Globe className="h-[15px] w-[15px]" />
        </TrackedLink>
      )}
      {profile.instagram_handle && (
        <a
          href={`https://instagram.com/${profile.instagram_handle}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Instagram"
          title={`@${profile.instagram_handle}`}
          className={ICON_BTN}
        >
          <Instagram className="h-[15px] w-[15px]" />
        </a>
      )}
      <ShareTrigger
        variant="icon"
        className={ICON_BTN}
        payload={{
          type: "profile",
          title: profile.full_name ?? profile.username,
          sub: hideLocation ? "" : [profile.city, profile.country].filter(Boolean).join(", "),
          price: null,
          tag: profile.role === "partner" ? "PARTNER" : "PATRON",
          handle: `@${profile.username}`,
          imageUrl: profile.avatar_url,
          shareUrl: `https://patronage.nz/${profile.username}`,
        }}
      />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════ PARTNER ═════

export interface PastOpportunityRow {
  id: string;
  slug: string | null;
  title: string;
  type: string;
  deadline: string | null;
  featured_image_url: string | null;
  selectedCount: number;
}

interface PartnerProps {
  profile: ProfileForView;
  displayName: string;
  isOwner: boolean;
  canMessage: boolean;
  /** Shown when the artist can't message — explains how to unlock messaging. */
  messageHint?: string;
  verified: boolean;
  /** An admin-made profile nobody has claimed yet. It has not partnered with
   *  Patronage, so anything that says it has is left off. */
  unclaimed?: boolean;
  isAuthenticated?: boolean;
  activeOpps: Opportunity[];
  pastOpps: PastOpportunityRow[];
  commissionedArtists: ArtistTileData[];
  listedCount: number;
  selectedTotal: number;
  /** The consented roster (186). Galleries show represented artists; residency
   *  programmes show who has been through, with years. Empty for every other
   *  category, which keeps no roster at all. */
  roster: OrgRoster;
  /** The people who run this organisation, named only when they have a real
   *  public profile. */
  owners?: ArtistTileData[];
  /** Set only for a regional arts body with a region. The artists of that
   *  region are not this organisation's to list, so the page points at the
   *  region rather than reproducing it. */
  regionLink: { slug: string; name: string } | null;
  /** The region's most complete artist profiles, already capped, for a regional
   *  arts body's page. They are in the region, not on this organisation's list. */
  regionArtists?: Array<{ artist: ProfileWithImage; location: string | null }>;
  alreadyFollowing?: boolean;
  /** Owner only. Follower numbers are never shown publicly (016). */
  followerCount?: number | null;
  /** The viewer's saved opportunities among this organisation's open ones. */
  savedIds?: string[];
}

/** The cover strip across the top, as on an artist's page: their banner, else
 *  their gradient. An optional back link sits in its top-left corner. */
function ProfileCover({ src, focusY, username, alt, back }: { src: string | null; focusY: number | null; username: string; alt: string; back?: { href: string; label: string } }) {
  return (
    <div className="relative h-[200px] w-full overflow-hidden sm:h-[300px]">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: `center ${focusY ?? 50}%` }} />
      ) : (
        <div className="absolute inset-0" style={{ background: getBannerGradient(username) }} />
      )}
      {back && <div className={COVER_SCRIM} aria-hidden />}
      {back && (
        <Link href={back.href} className={`${COVER_BACK_LINK} left-6 sm:left-12`}>
          ← {back.label}
        </Link>
      )}
    </div>
  );
}

export function PartnerProfileView({
  profile, displayName, isOwner, canMessage, messageHint, verified, unclaimed = false,
  isAuthenticated = false, activeOpps, pastOpps, commissionedArtists, listedCount, selectedTotal, roster,
  owners = [], regionLink, regionArtists = [], alreadyFollowing = false, followerCount = null, savedIds = [],
}: PartnerProps) {
  // R11 Partner profile + Partner owner boards: identity and cover side by side,
  // then Open now / Past rounds / Members, with the facts in a column beside.
  const cover = profile.featured_image_url ?? null;
  const loc = [profile.city, profile.country].filter(Boolean).join(", ");
  const since = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-NZ", { month: "long", year: "numeric" })
    : null;
  const orgType = profile.organisation_type
    ? profile.organisation_type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())
    : "Organisation";
  const site = profile.website_url ? profile.website_url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : null;
  const saved = new Set(savedIds);
  const ownerOnly = "group-data-[visitor=true]/owner:hidden";
  const H2 = "mb-3.5 border-b border-foreground pb-2.5 text-[20px] font-normal leading-[26px]";
  const rosterNoun = roster.relationship === "member" ? "member" : profile.org_category === "school" ? "student" : "artist";

  const facts: Array<[string, string]> = [
    ...(!unclaimed ? [["Runs this page", displayName] as [string, string]] : []),
    ...(since && !unclaimed ? [["On Patronage since", since] as [string, string]] : []),
    ["Opportunities listed", String(listedCount)],
    ["Open now", String(activeOpps.length)],
    ["Artists selected through Patronage", selectedTotal > 0 ? String(selectedTotal) : "None yet"],
    ...(loc ? [["Based in", loc] as [string, string]] : []),
    ...(verified ? [["Status", "Verified partner"] as [string, string]] : []),
    ...(profile.organisation_type === "charity" ? [["Charity", "Registered"] as [string, string]] : []),
  ];

  const tile = (a: ArtistTileData, sub?: string | null) => (
    <Link key={a.id} href={`/${a.username}`} className="group block border border-border bg-white">
      {a.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.avatar_url} alt="" loading="lazy" className="aspect-square w-full object-cover grayscale-[35%] transition group-hover:grayscale-0" />
      ) : (
        <div className="aspect-square w-full" style={{ background: getBannerGradient(a.username) }} />
      )}
      <div className="px-2.5 pb-2.5 pt-2">
        <p className="truncate text-[14px]">{a.full_name ?? a.username}</p>
        {(sub ?? a.medium?.[0]) && <p className="truncate text-[13px] text-[color:var(--ink3)]">{sub ?? a.medium?.[0]}</p>}
      </div>
    </Link>
  );

  const body = (
    <div className="mx-auto max-w-[1600px]">
      <ProfileCover src={cover} focusY={profile.banner_focus_y ?? null} username={profile.username} alt={`${displayName} cover`} back={{ href: "/partners", label: "Organisations" }} />

      <section className="px-6 pb-12 sm:px-12">
        <div>
          <div className="relative -mt-12 flex size-[112px] items-center justify-center overflow-hidden border-4 border-background bg-white p-2 sm:-mt-14 sm:size-[152px] sm:p-3">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} alt={`${displayName} logo`} className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-[28px] font-medium">{initials(displayName)}</span>
            )}
          </div>
          <p className="mt-5 text-[13px] text-[color:var(--ink3)]">{[orgType, profile.city, profile.is_nationwide ? ALL_NZ_LABEL : null].filter(Boolean).join(" · ")}</p>
          <h1 className="mt-1 text-[40px] font-normal leading-[44px] tracking-[-0.02em] sm:text-[56px] sm:leading-[60px]">{displayName}</h1>
          {profile.bio && <p className="mt-4 max-w-[600px] whitespace-pre-wrap text-[17px] leading-[26px] text-[#44403C]">{profile.bio}</p>}

          {unclaimed && !isOwner && (
            <div className="mt-5 max-w-[600px]">
              <PartnerClaimPrompt profileId={profile.id} username={profile.username} displayName={displayName} />
            </div>
          )}
          {!unclaimed && since && <p className="mt-3.5 text-[13px] text-[color:var(--ink3)]">Run by {displayName} · Since {since}</p>}

          <div className="mt-6 flex flex-wrap items-center gap-2">
            {!isOwner && (
              <FollowButton followingId={profile.id} initialIsFollowing={alreadyFollowing} isAuthenticated={isAuthenticated} />
            )}
            {!isOwner && !regionLink && (unclaimed || canMessage || !isAuthenticated) && (
              <PartnerEnquireButton
                profileId={profile.id}
                username={profile.username}
                displayName={displayName}
                mode={unclaimed ? "unclaimed" : canMessage ? "member" : "signed_out"}
              />
            )}
            {profile.organisation_type === "charity" && profile.donation_enabled && profile.donation_url && (
              <a href={profile.donation_url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Support</a>
            )}
            {site && profile.website_url && (
              <TrackedLink href={profile.website_url} profileId={profile.id} username={profile.username} eventType="website_click" className="btn btn-outline">
                {site} ↗
              </TrackedLink>
            )}
            {profile.instagram_handle && (
              <a href={`https://instagram.com/${profile.instagram_handle}`} target="_blank" rel="noopener noreferrer" aria-label="Instagram" title={`@${profile.instagram_handle}`} className="ui-sq">
                <Instagram className="h-[15px] w-[15px]" />
              </a>
            )}
            <ShareTrigger
              variant="icon"
              className="ui-sq"
              payload={{
                type: "profile",
                title: displayName,
                sub: loc,
                price: null,
                tag: "PARTNER",
                handle: `@${profile.username}`,
                imageUrl: profile.avatar_url,
                shareUrl: `https://patronage.nz/${profile.username}`,
              }}
            />
          </div>
          {!unclaimed && !canMessage && isAuthenticated && messageHint && !regionLink && !isOwner && (
            <p className="mt-2.5 max-w-[600px] text-[13px] text-[color:var(--ink3)]">{messageHint}</p>
          )}
        </div>
      </section>

      {isOwner && (
        <div className={`px-6 pb-9 sm:px-12 ${ownerOnly}`}>
          <div className="grid grid-cols-1 gap-8 bg-[#F2F1EF] p-6 md:grid-cols-3">
            <div>
              <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Only you see this</p>
              <p className="text-[28px] leading-8">{followerCount ?? 0} follower{followerCount === 1 ? "" : "s"}</p>
            </div>
            <div>
              <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">List an opportunity</p>
              <Link href="/partner/list-free" className="block border-b border-[#E0DDD8] py-2 hover:text-[color:var(--brand)]">
                <span className="block text-[15px]">Free listing</span>
                <span className="block text-[13px] text-[color:var(--ink3)]">Links to your own site. Artists apply there.</span>
              </Link>
              <div className="py-2">
                <span className="block text-[15px]">Through Patronage</span>
                <span className="block text-[13px] text-[color:var(--ink3)]">Review applications on Patronage. Coming soon.</span>
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">People on this page</p>
              <Link href="/partner/roster" className="block border-b border-[#E0DDD8] py-2 hover:text-[color:var(--brand)]">
                <span className="block text-[15px]">Invite members</span>
                <span className="block text-[13px] text-[color:var(--ink3)]">They accept before they appear under Members.</span>
              </Link>
              <Link href="/partner/members" className="block py-2 text-[15px] hover:text-[color:var(--brand)]">Your team</Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-12 px-6 pb-[72px] sm:px-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16">
        <main className="min-w-0">
          <h2 className={H2}>Open now</h2>
          {activeOpps.length > 0 ? (
            <div className="border-b border-border">
              {activeOpps.map((opp) => {
                const days = daysUntilDeadline(opp.deadline);
                return (
                  <div key={opp.id} className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-t border-border py-4 first:border-t-0 sm:grid-cols-[64px_minmax(0,1fr)_auto_auto]">
                    <div className="flex h-16 w-16 items-center justify-center bg-white p-1.5">
                      {opp.featured_image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={opp.featured_image_url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-center text-[9px] uppercase text-[color:var(--ink3)]">{opp.type}</span>
                      )}
                    </div>
                    <Link href={`/opportunities/${opp.slug ?? opp.id}`} className="min-w-0">
                      <span className="line-clamp-2 text-[17px] leading-6 sm:text-[19px] sm:leading-[26px]">{opp.title}</span>
                      <span className="mt-0.5 block text-[13px] text-[color:var(--ink3)]">
                        {[opp.type ? opp.type.charAt(0).toUpperCase() + opp.type.slice(1) : null, opp.city ?? opp.country, opp.routing_type === "pipeline" ? "through Patronage" : isOwner ? "links to your site" : `links to ${displayName}’s site`].filter(Boolean).join(" · ")}
                      </span>
                    </Link>
                    <div className="col-start-2 sm:col-start-auto sm:text-right">
                      <p className="text-[15px]">{opp.deadline ? `Closes ${new Date(opp.deadline).toLocaleDateString("en-NZ", { day: "numeric", month: "long" })}` : "Open"}</p>
                      {days !== null && days >= 0 && <p className="text-[13px] text-[color:var(--ink3)]">{days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`}</p>}
                    </div>
                    <div className="col-start-2 flex gap-1.5 sm:col-start-auto">
                      {isOwner ? (
                        <span className={`flex gap-1.5 ${ownerOnly}`}>
                          <Link href={`/partner/opportunities/${opp.id}/edit`} className="btn btn-outline h-9 text-[13px]">Edit</Link>
                          <Link href={`/partner/opportunities/${opp.id}/manage`} className="btn btn-outline h-9 text-[13px]">Manage</Link>
                        </span>
                      ) : (
                        <SaveButton opportunityId={opp.id} initialSaved={saved.has(opp.id)} isAuthenticated={isAuthenticated} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-[#C9C4BE] px-5 py-4">
              <div>
                <p className="text-[17px]">Nothing listed on Patronage yet.</p>
                {!isOwner && <p className="mt-0.5 text-[13px] text-[color:var(--ink3)]">Follow to hear if {displayName} lists an opportunity here.</p>}
              </div>
              {isOwner ? (
                <Link href="/partner/list-free" className="btn btn-primary">List an opportunity</Link>
              ) : (
                <Link href="/opportunities" className="btn btn-outline">Open opportunities</Link>
              )}
            </div>
          )}

          {pastOpps.length > 0 ? (
            <div className="mt-11">
              <h2 className={H2}>Past rounds on Patronage</h2>
              {pastOpps.map((opp) => (
                <Link key={opp.id} href={`/opportunities/${opp.slug ?? opp.id}`} className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-4 border-b border-border py-3.5 hover:opacity-75 sm:grid-cols-[64px_minmax(0,1fr)_auto]">
                  <span className="flex h-16 w-16 items-center justify-center bg-white p-1.5">
                    {opp.featured_image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={opp.featured_image_url} alt="" className="max-h-full max-w-full object-contain" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[17px] leading-6">{opp.title}</span>
                    <span className="block text-[13px] text-[color:var(--ink3)]">
                      {[opp.type ? opp.type.charAt(0).toUpperCase() + opp.type.slice(1) : null, opp.deadline ? `closed ${new Date(opp.deadline).toLocaleDateString("en-NZ", { month: "long", year: "numeric" })}` : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {opp.selectedCount > 0 && (
                    <span className="col-start-2 text-[14px] sm:col-start-auto sm:text-right">
                      {opp.selectedCount} artist{opp.selectedCount !== 1 ? "s" : ""} selected through Patronage
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ) : isOwner ? (
            <div className={`mt-11 ${ownerOnly}`}>
              <h2 className={H2}>Past rounds · hidden from visitors until there is one</h2>
              <div className="border border-dashed border-[#C9C4BE] px-5 py-4 text-[16px]">
                {activeOpps[0]?.deadline
                  ? `Your first past round appears here after ${new Date(activeOpps[0].deadline).toLocaleDateString("en-NZ", { day: "numeric", month: "long" })}.`
                  : "Your first past round appears here once an opportunity closes."}
              </div>
            </div>
          ) : null}

          {roster.artists.length > 0 ? (
            <div className="mt-11">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className={`${H2} flex-1`}>{rosterHeading(roster.relationship, profile.org_category)}</h2>
              </div>
              <p className="-mt-1.5 mb-3.5 text-[13px] text-[color:var(--ink3)]">
                {roster.artists.length} {rosterNoun}{roster.artists.length !== 1 ? "s" : ""} · Everyone shown chose to be listed
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {roster.artists.map((a) => tile(a, roster.relationship === "participant" ? affiliationYears(a) : null))}
              </div>
            </div>
          ) : isOwner && (roster.relationship === "member" || roster.relationship === "represented" || roster.relationship === "participant") ? (
            <div className={`mt-11 ${ownerOnly}`}>
              <h2 className={H2}>{rosterHeading(roster.relationship, profile.org_category)} · hidden from visitors until someone accepts</h2>
              <div className="flex flex-wrap items-center justify-between gap-4 border border-dashed border-[#C9C4BE] px-5 py-4">
                <p className="text-[16px]">Show the artists in your {roster.relationship === "member" ? "society" : "programme"}.</p>
                <Link href="/partner/roster" className="btn btn-primary">Invite members</Link>
              </div>
            </div>
          ) : null}

          {owners.length > 0 && (
            <div className="mt-11">
              <h2 className={H2}>Run by</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{owners.map((o) => tile(o))}</div>
            </div>
          )}

          {commissionedArtists.length > 0 && (
            <div className="mt-11">
              <h2 className={H2}>Commissioned through Patronage</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{commissionedArtists.map((a) => tile(a))}</div>
            </div>
          )}

          {regionLink && regionArtists.length > 0 && (
            <div className="mt-11">
              <div className="mb-3.5 flex items-baseline justify-between gap-4 border-b border-foreground pb-2.5">
                <h2 className="text-[20px] font-normal leading-[26px]">Artists in {regionLink.name}</h2>
                <Link href={`/artists/${regionLink.slug}`} className="border-b border-[#A8A29E] text-[14px] hover:border-foreground">All artists in {regionLink.name}</Link>
              </div>
              <p className="-mt-1.5 mb-3.5 text-[13px] text-[color:var(--ink3)]">Artists who live and work in the region. They aren’t {displayName}’s list.</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {regionArtists.map(({ artist, location }) => (
                  <ArtistCard key={artist.id} artist={artist} view="gallery" locationText={location} />
                ))}
              </div>
            </div>
          )}
        </main>

        <aside className="lg:sticky lg:top-5">
          <h2 className={H2}>On Patronage</h2>
          <dl className="border-b border-[#EFEEEC]">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-t border-[#EFEEEC] py-2.5 text-[14px] first:border-t-0">
                <dt className="text-[#57534E]">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </div>
  );

  return isOwner ? <OwnerViewToggle>{body}</OwnerViewToggle> : body;
}

// ═══════════════════════════════════════════════════════════════ PATRON ══════

export interface CollectedWorkTile {
  id: string;
  url: string | null;
  title: string | null;
  artistName: string | null;
  href: string | null;
  /** Natural size, so the work shows at its own proportions. */
  width?: number | null;
  height?: number | null;
  /** Who has vouched for the record: "Recorded by artist", "Confirmed by artist"… */
  status?: { label: string; byArtist: boolean } | null;
}

interface PatronProps {
  profile: ProfileForView;
  displayName: string;
  isOwner: boolean;
  canMessage: boolean;
  /** Shown when the artist can't message — explains how to unlock messaging. */
  messageHint?: string;
  isAuthenticated: boolean;
  alreadyFollowing: boolean;
  followingArtists: ArtistTileData[];
  collectedWorks: CollectedWorkTile[];
  showCollection: boolean;
  /** Migration 170 — mask identity for visitors: neutral portrait, "Private
   *  supporter" name, no bio/links/collection. Following stays public. */
  privateSupporter?: boolean;
  /** Settings privacy toggles, already resolved for the viewer (owner → true). */
  showTaste?: boolean;
  showLocation?: boolean;
}

/** "painting, printmaking and photography" */
function listJoin(xs: string[]): string {
  const l = xs.map((x) => x.toLowerCase());
  return l.length <= 1 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`;
}

const PATRON_LABEL = "text-[11px] uppercase leading-[14px] tracking-[0.08em] text-[color:var(--fg-subtle)]";

// R11 patron profile: portrait, name and bio with the actions beside them;
// the collection as works at their own proportions with title and artist
// under each; then the artists they follow. No dollar amounts anywhere.
export function PatronProfileView({
  profile, displayName, isOwner, canMessage, messageHint, isAuthenticated, alreadyFollowing,
  followingArtists, collectedWorks, showCollection, privateSupporter = false,
  showTaste = true, showLocation = true,
}: PatronProps) {
  const name = privateSupporter ? "Private supporter" : displayName;
  const loc = privateSupporter || !showLocation ? "" : [profile.city, profile.country].filter(Boolean).join(", ");
  const taste = showTaste && !privateSupporter ? (profile.medium ?? []) : [];
  const since = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString("en-NZ", { month: "long", year: "numeric" })
    : null;
  const meta = [loc, "Patron", since && `Since ${since}`].filter(Boolean).join(" · ");
  const portrait = !privateSupporter ? profile.avatar_url : null;
  // The banner, when they've added one; hidden with everything else for a private supporter.
  const banner = !privateSupporter ? profile.featured_image_url ?? null : null;
  const works = !privateSupporter && showCollection ? collectedWorks : [];

  return (
    <div>
      <ProfileCover src={banner} focusY={profile.banner_focus_y ?? null} username={privateSupporter ? "private" : profile.username} alt={`${name} cover`} />

      {/* ── Identity ── */}
      <section className="border-b border-border">
        <div className={`${INNER} grid grid-cols-1 items-start gap-6 pb-11 md:grid-cols-[120px_minmax(0,1fr)] lg:grid-cols-[120px_minmax(0,1fr)_300px] lg:gap-8`}>
          <div className="relative -mt-12 flex h-24 w-24 items-center justify-center overflow-hidden border-4 border-background bg-[#E4E9E8] text-[32px] text-[color:var(--fg-muted)] sm:-mt-14 sm:h-[120px] sm:w-[120px] sm:text-[40px]">
            {portrait ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={portrait} alt="" className="h-full w-full object-cover" />
            ) : privateSupporter ? null : (
              <span aria-hidden>{initials(displayName)}</span>
            )}
          </div>

          <div className="min-w-0 md:pt-6">
            <p className={`${PATRON_LABEL} mb-1.5`}>Patron</p>
            <h1 className="text-[40px] font-normal leading-[44px] tracking-[-0.03em] sm:text-[56px] sm:leading-[60px]">{name}</h1>
            <p className="mt-1.5 text-[14px] text-[color:var(--fg-muted)]">{meta}</p>
            {!privateSupporter && profile.is_patronage_supported && (
              <p className="mt-3"><span className={BADGE_GREEN}>With Patronage</span></p>
            )}
            {!privateSupporter && profile.bio && (
              <p className="mt-4 max-w-[640px] whitespace-pre-wrap text-[17px] leading-[27px] text-[#292524]">{profile.bio}</p>
            )}
            {taste.length > 0 && (
              <p className="mt-3 text-[14px] text-[color:var(--ink2,#57534E)]">Drawn to {listJoin(taste)}</p>
            )}
            {privateSupporter && (
              <p className="mt-4 max-w-[560px] text-[15px] leading-[23px] text-[color:var(--fg-muted)]">This collection is private.</p>
            )}
          </div>

          <div className="flex flex-col gap-2 md:col-span-2 lg:col-span-1 lg:pt-6">
            {isOwner ? (
              <Link href="/profile/edit" className="btn btn-outline w-full">Edit profile</Link>
            ) : (
              !profile.is_minor && (
                <FollowButton followingId={profile.id} initialIsFollowing={alreadyFollowing} isAuthenticated={isAuthenticated} />
              )
            )}
            {canMessage && <MessageButton otherUserId={profile.id} />}
            {!privateSupporter && (
              <div className="flex items-center gap-1.5">
                <IconLinks profile={profile} hideLocation={!showLocation} />
              </div>
            )}
            {!canMessage && messageHint && (
              <p className="mt-1 text-[13px] leading-5 text-[color:var(--fg-muted)]">{messageHint}</p>
            )}
            {!isAuthenticated && !isOwner && (
              <p className="mt-1 text-[13px] leading-5 text-[color:var(--fg-muted)]">Sign in to follow.</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Collection: each work at its own proportions, never cropped ── */}
      {works.length > 0 && (
        <section className={`${INNER} pb-2 pt-9`}>
          <h2 className={`${PATRON_LABEL} mb-3.5`}>Collection</h2>
          <div className="flex flex-wrap gap-x-2 gap-y-6">
            {works.map((w) => {
              const r = w.width && w.height ? Math.min(Math.max(w.width / w.height, 0.4), 3) : 1;
              const body = (
                <>
                  <div className="bg-[#F0EEEA] p-3 sm:p-4" style={{ aspectRatio: String(r) }}>
                    {w.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={w.url} alt={[w.title, w.artistName && `by ${w.artistName}`].filter(Boolean).join(" ")} loading="lazy" className="h-full w-full object-contain transition-opacity duration-200 group-hover:opacity-85" />
                    ) : null}
                  </div>
                  {w.title && <p className="mt-1.5 truncate text-[14px]">{w.title}</p>}
                  {w.artistName && <p className="truncate text-[13px] text-[color:var(--fg-muted)]">{w.artistName}</p>}
                  {w.status && (
                    <p className={`mt-[3px] flex items-center gap-1.5 text-[12px] ${w.status.byArtist ? "text-[#44403C]" : "text-[color:var(--fg-muted)]"}`}>
                      <span aria-hidden className={`inline-block h-[7px] w-[7px] shrink-0 ${w.status.byArtist ? "bg-foreground" : "border border-[#A8A29E] bg-white"}`} />
                      {w.status.label}
                    </p>
                  )}
                </>
              );
              // Grows in proportion to its shape, so a row's works share one height.
              const style = { flexGrow: r, flexBasis: `${Math.round(r * 220)}px` };
              return w.href ? (
                <Link key={w.id} href={w.href} className="group block min-w-0" style={style}>{body}</Link>
              ) : (
                <div key={w.id} className="min-w-0" style={style}>{body}</div>
              );
            })}
            {/* Takes up the slack on the last row, so a lone work isn't stretched. */}
            <div aria-hidden style={{ flexGrow: 6, flexBasis: 0 }} />
          </div>
        </section>
      )}

      {/* ── Following — public unless "Show who you follow" is off (the page
             passes an empty list to visitors then) ── */}
      {(followingArtists.length > 0 || isOwner) && (
        <section className={`${INNER} pb-20 pt-9`}>
          <h2 className={`${PATRON_LABEL} mb-3.5`}>
            Following · {followingArtists.length} artist{followingArtists.length !== 1 ? "s" : ""}
          </h2>
          {followingArtists.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {followingArtists.map((a) => (
                <Link key={a.id} href={`/${a.username}`} className="group block border border-[#EFEEEC] bg-white">
                  {a.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.avatar_url} alt="" loading="lazy" className="aspect-square w-full object-cover transition-opacity duration-200 group-hover:opacity-85" />
                  ) : (
                    <div className="aspect-square w-full" style={{ background: getBannerGradient(a.username) }} />
                  )}
                  <div className="px-[11px] pb-[11px] pt-[9px]">
                    <p className="truncate text-[14px] leading-5">{a.full_name ?? a.username}</p>
                    {a.medium?.[0] && <p className="truncate text-[13px] text-[color:var(--fg-muted)]">{a.medium[0]}</p>}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not following anyone yet.</p>
          )}
        </section>
      )}
    </div>
  );
}

/** Whole days until the end of a deadline day; null when there is none. */
function daysUntilDeadline(deadline: string | null): number | null {
  return deadline ? Math.ceil((new Date(deadline + "T23:59:59").getTime() - Date.now()) / 86_400_000) : null;
}
