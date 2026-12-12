import { notFound, redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfile } from "@/lib/profiles";
import { isProfileComplete } from "@/lib/profile-completion";
import { getArtistUpdates } from "@/lib/feed";
import { isFollowing } from "@/lib/follows";
import { getArtistProjects } from "@/lib/projects";
import { ChevronDown, Globe, Instagram } from "lucide-react";
import { RichText } from "@/components/ui/RichText";
import { ReadMore } from "@/components/ui/ReadMore";
import { stripRichText } from "@/lib/rich-text";
import { formatPrice } from "@/lib/format-price";
import { MessageButton } from "@/components/profile/MessageButton";
import { ProfileViewLogger } from "@/components/profile/ProfileViewLogger";
import { TrackedLink } from "@/components/profile/TrackedLink";
import { LazyCreateUpdateModal } from "@/components/feed/LazyCreateUpdateModal";
import { FollowButton } from "@/components/profile/FollowButton";
import { SaveToBoard } from "@/components/boards/SaveToBoard";
import {
  PartnerProfileView,
  PatronProfileView,
  type ArtistTileData,
  type PastOpportunityRow,
  type CollectedWorkTile,
} from "@/components/profile/OrgPatronProfiles";
import { getArtistAffiliations, getOrgRoster, type OrgRoster } from "@/lib/affiliations";
import { getPublicOrgOwners, type PublicOwner } from "@/lib/partner-members";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CampaignForProfile } from "@/components/profile/CampaignsSection";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import dynamic from "next/dynamic";
import { ProfileUpdatesSection } from "@/components/profile/ProfileUpdatesSection";
import { ProfileSectionNav } from "@/components/profile/ProfileSectionNav";

const WorkTab = dynamic(() =>
  import("@/components/profile/tabs/WorkTab").then((m) => ({ default: m.WorkTab }))
);
const CvTab = dynamic(() =>
  import("@/components/profile/tabs/CvTab").then((m) => ({ default: m.CvTab }))
);
const SupportTab = dynamic(() =>
  import("@/components/profile/tabs/SupportTab").then((m) => ({ default: m.SupportTab }))
);
import type { ExhibitionEntry, BibliographyEntry, Profile, Opportunity, Artwork, CreativeWork, ProfileAchievement, SupportTier, PortfolioImage, ProfileWithImage } from "@/types/database";
import { getCitiesForRegion, getRegions } from "@/lib/regions";
import { byCompleteness, isPresentable } from "@/lib/artist-completeness";
import { regionalTownLabel } from "@/lib/region-location";
import type { EditionOption } from "@/components/feed/WorksJustifiedGrid";
import { computeBadges } from "@/lib/badges";
import { getBannerGradient } from "@/lib/defaults";
import { HideBlogCardToggle } from "@/components/profile/HideBlogCardToggle";

const DISCIPLINE_LABELS: Record<string, string> = {
  visual_art: "Visual Art", music: "Music", poetry: "Poetry",
  writing: "Writing", dance: "Dance", film: "Film",
  photography: "Photography", craft: "Craft", performance: "Performance", other: "Other",
};

interface Props {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string; ptab?: string; artwork?: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { username } = await params;
  const profile = await getProfile(username);
  if (!profile) return { title: "Artist not found" };

  const displayName = profile.full_name ?? profile.username;

  // Private supporters (migration 170): never leak the name into metadata
  const metaIsArtist = profile.role === "artist" || profile.role === "owner";
  if (!metaIsArtist && profile.role !== "partner" && profile.private_supporter) {
    const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
    return {
      title: "Private supporter",
      description: "This patron supports artists on Patronage privately.",
      alternates: { canonical: `${base}/${username}` },
      robots: { index: false },
    };
  }

  // Under 18: the page opens from its own link, but it is kept out of search
  // and carries nothing a link preview or crawler could lift.
  if (profile.is_minor) {
    return {
      title: displayName,
      description: "A profile on Patronage.",
      robots: { index: false, follow: false },
    };
  }

  // A patron's Settings privacy toggles apply to metadata too — it's what
  // every visitor and link preview sees. (For a patron, `medium` is taste.)
  const isPatronMeta = !metaIsArtist && profile.role !== "partner";
  const metaTaste = isPatronMeta && profile.show_taste === false ? [] : (profile.medium ?? []);
  const metaCountry = isPatronMeta && profile.show_location === false ? null : profile.country;

  // Discipline labels for title
  const disciplineLabels = profile.disciplines?.length
    ? profile.disciplines.map((d) => DISCIPLINE_LABELS[d] ?? d)
    : metaTaste;
  const disciplineStr = disciplineLabels.join(", ");
  const isOrgMeta = profile.role === "partner";

  const pageTitle = disciplineStr ? `${displayName}, ${disciplineStr}` : displayName;
  const title = `${pageTitle} | Patronage`;

  // Bio truncated to 155 chars; fallback builds a keyword-rich sentence from
  // available data. An organisation gets its own fallback — "portfolio... CV"
  // describes an artist, not a funding body or gallery.
  const plainBio = profile.bio ? stripRichText(profile.bio) : "";
  const description = plainBio
    ? plainBio.length > 155
      ? plainBio.slice(0, 152) + "…"
      : plainBio
    : isOrgMeta
      ? `${displayName} on Patronage — arts organisation${profile.country ? ` in ${profile.country}` : ""}. Browse the artists and opportunities connected to them.`
      : disciplineStr && metaCountry
        ? `${displayName} is a ${disciplineStr} based in ${metaCountry}. View portfolio, studio updates, and CV on Patronage.`
        : disciplineStr
          ? `${displayName} is a ${disciplineStr}. View portfolio, studio updates, and CV on Patronage.`
          : `View ${displayName}'s portfolio, studio updates, and CV on Patronage.`;

  // OG image: featured banner first, avatar fallback
  const ogImageUrl = profile.featured_image_url ?? profile.avatar_url ?? null;
  const ogImage = ogImageUrl
    ? { url: ogImageUrl, width: 1200, height: 630, alt: `${displayName} | Patronage` }
    : null;

  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
  const profileUrl = `${BASE_URL}/${username}`;

  return {
    title: pageTitle,
    description,
    alternates: { canonical: profileUrl },
    // An unclaimed shadow profile (e.g. a regional org created ahead of being
    // claimed) is indexed once it has a bio — the same rule the organisations
    // sitemap uses. An empty placeholder stays out of search.
    ...(profile.account_status === "shadow" && !profile.bio?.trim() && { robots: { index: false } }),
    openGraph: {
      title,
      description,
      url: profileUrl,
      type: "profile",
      siteName: "Patronage",
      locale: "en_NZ",
      ...(ogImage && { images: [ogImage] }),
      ...(profile.full_name && {
        firstName: profile.full_name.split(" ")[0],
        lastName: profile.full_name.split(" ").slice(1).join(" ") || undefined,
      }),
      username,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(ogImage && { images: [ogImage.url] }),
    },
  };
}

export default async function ArtistProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  // v2: all profiles are a single scrolling page — legacy ?tab=/?ptab= links
  // land on the page and can deep-link via #work / #cv / #support anchors.
  const { artwork: artworkParam } = await searchParams;

  // Legacy ?artwork= deep links used to scroll-and-open a modal in the
  // available-works grid; the artwork detail page is now the canonical target.
  if (artworkParam) redirect(`/${username}/works/${artworkParam}`);

  // Profile and auth resolve in one wave; getServerUser is request-deduped
  // with the Header so this adds no extra auth round-trip.
  const [profile, { supabase, user }] = await Promise.all([
    getProfile(username),
    getServerUser(),
  ]);
  if (!profile) notFound();

  const canMessage = !!user && user.id !== profile.id;
  const isOwner = !!user && user.id === profile.id;

  const isArtistProfile = profile.role === "artist" || profile.role === "owner";

  // ── Section-fetch flags — v2 profile is a single scrolling page (no tabs),
  // so every artist section loads on the one request.
  const needsPortfolio        = isArtistProfile;
  const needsUpdates          = isArtistProfile;
  const needsProjects         = isArtistProfile && !isOwner;
  const needsSold             = isArtistProfile;
  const needsCreative         = isArtistProfile;
  const needsAchievements     = isArtistProfile;
  const needsTiers            = isArtistProfile && profile.support_enabled;
  const needsCollaborations   = isArtistProfile;
  const needsArtistCollection = isArtistProfile;
  const needsSeries           = isArtistProfile;
  const needsSeriesArtworkIds = isArtistProfile && needsPortfolio;

  // Available works — extracted as a named promise so the editions lookup can
  // chain on its result instead of gating a second sequential wave.
  const availableWorksPromise: PromiseLike<Artwork[]> = isArtistProfile
    ? (() => {
        const q = supabase
          .from("artworks")
          .select("*")
          .eq("profile_id", profile.id)
          .eq("is_available", true);
        return (!isOwner ? q.eq("hide_available", false) : q)
          .order("position", { ascending: true })
          .then(({ data }) => (data ?? []) as Artwork[]);
      })()
    : Promise.resolve([]);

  // ── Phase 2 (started FIRST, unawaited): section fetches. These depend only
  // on the profile row, so they run concurrently with Phase 1 below instead of
  // as a second sequential wave.
  const phase2Promise = Promise.all([
    needsPortfolio
      ? supabase
          .from("artworks")
          .select("*")
          .eq("profile_id", profile.id)
          .eq("creator_id", profile.id)
          .eq("current_owner_id", profile.id)
          .eq("hide_from_archive", false)
          .order("position", { ascending: true })
          .then(({ data }) => data ?? [])
      : Promise.resolve([]),
    // 200, not the default 30 — "From the studio" expands to an "All
    // Updates" view that needs every update, not just a preview page's worth.
    needsUpdates ? getArtistUpdates(profile.id, 200) : Promise.resolve([]),
    needsProjects ? getArtistProjects(profile.id) : Promise.resolve([]),
    needsSold
      ? supabase
          .from("artworks")
          .select("*, owner_profile:current_owner_id(username, full_name), editions(id, type)")
          .eq("creator_id", profile.id)
          .neq("current_owner_id", profile.id)
          .order("created_at", { ascending: false })
          .then(({ data }) => (data ?? []).filter((w) => {
            // Only show originals in the artist's sold section.
            // Print editions (limited/open/product) appear in patron collections instead.
            const eds = (w.editions as { id: string; type: string }[] | null) ?? [];
            return eds.length === 0 || eds.every(e => e.type === "original");
          }))
      : Promise.resolve([]),
    needsCreative
      ? supabase
          .from("creative_works")
          .select("*")
          .eq("profile_id", profile.id)
          .order("position", { ascending: true })
          .then(({ data }) => (data ?? []) as CreativeWork[])
      : Promise.resolve([] as CreativeWork[]),
    needsAchievements
      ? supabase
          .from("profile_achievements")
          .select("*")
          .eq("profile_id", profile.id)
          .order("year", { ascending: false })
          .then(({ data }) => (data ?? []) as ProfileAchievement[])
      : Promise.resolve([] as ProfileAchievement[]),
    needsTiers
      ? supabase
          .from("support_tiers")
          .select("*")
          .eq("profile_id", profile.id)
          .order("sort_order", { ascending: true })
          .then(({ data }) => (data ?? []) as SupportTier[])
      : Promise.resolve([] as SupportTier[]),
    needsCollaborations
      ? supabase
          .from("artworks")
          .select("id, url, caption, creator_profile:profile_id(username, full_name)")
          .contains("collaborator_ids", [profile.id])
          .eq("is_available", false)
          .order("created_at", { ascending: false })
          .limit(24)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .then(({ data }) => (data ?? []) as unknown as Array<{ id: string; url: string | null; caption: string | null; creator_profile: { username: string; full_name: string | null } | null }>)
      : Promise.resolve([] as Array<{ id: string; url: string | null; caption: string | null; creator_profile: { username: string; full_name: string | null } | null }>),
    // Latest blog post featuring this artist (shown in identity block on all tabs)
    isArtistProfile
      ? supabase
          .from("blog_posts")
          .select("slug, title, image_url, published_at")
          .eq("featured_profile_id", profile.id)
          .eq("status", "published")
          .order("published_at", { ascending: false })
          .limit(1)
          .maybeSingle()
          .then(({ data }) => data as { slug: string; title: string; image_url: string | null; published_at: string | null } | null)
      : Promise.resolve(null),
    // Editions for available works — chained on the availableWorks promise so
    // it fires the moment the IDs exist rather than a full wave later.
    availableWorksPromise.then((works) =>
      isArtistProfile && works.length > 0
        ? supabase
            .from("editions")
            .select("id, work_id, label, type, price_cents, currency, poa, listing_mode, listed, sort_order, dimensions")
            .in("work_id", works.map((w) => w.id))
            .then(({ data }) => data ?? [])
        : Promise.resolve([])
    ),
    // Works in this artist's collection (queried via collection_membership.is_public)
    needsArtistCollection
      ? supabase
          .from("collection_membership")
          .select("position, artwork:artwork_id(*, creator_profile:creator_id(username, full_name, avatar_url))")
          .eq("holder_id", profile.id)
          .eq("is_public", true)
          .order("position", { ascending: true })
          .then(({ data }) => (data ?? []).map((m) => m.artwork).filter(Boolean))
      : Promise.resolve([]),
    // Series — for the Work tab series row
    needsSeries
      ? supabase
          .from("series")
          .select("id, title, slug, hero_image_url, is_featured, position, year, series_type, series_artworks(count), series_folio_images(count)")
          .eq("artist_id", profile.id)
          .order("position", { ascending: true })
          .then(({ data }) => (data ?? []).map(s => ({
            id: s.id,
            title: s.title,
            slug: s.slug,
            hero_image_url: s.hero_image_url as string | null,
            is_featured: s.is_featured as boolean,
            position: s.position as number,
            year: (s.year as number | null) ?? undefined,
            // A folio's panels are not artworks, so it counts its own images.
            artworkCount: Array.isArray(s.series_artworks)
              ? ((s.series_type === "folio"
                  ? (s.series_folio_images as { count: number }[] | null)?.[0]
                  : (s.series_artworks[0] as { count: number } | undefined))?.count ?? 0)
              : 0,
          })))
      : Promise.resolve([] as Array<{ id: string; title: string; slug: string; hero_image_url: string | null; is_featured: boolean; position: number; year?: number; artworkCount: number }>),
    // Series artwork IDs — to exclude from the portfolio gallery
    needsSeriesArtworkIds
      ? supabase
          .from("series")
          .select("series_artworks(artwork_id)")
          .eq("artist_id", profile.id)
          .then(({ data }) =>
            (data ?? []).flatMap(s =>
              (s.series_artworks as { artwork_id: string }[]).map(sa => sa.artwork_id)
            )
          )
      : Promise.resolve([] as string[]),
    // Featured works the artist has sold — surfaced in the Overview "Selected Work" strip
    needsPortfolio
      ? supabase
          .from("artworks")
          .select("*, editions(id, type)")
          .eq("creator_id", profile.id)
          .neq("current_owner_id", profile.id)
          .eq("is_featured", true)
          .eq("hide_from_archive", false)
          .order("position", { ascending: true })
          .then(({ data }) => (data ?? []).filter((w) => {
            const eds = (w.editions as { id: string; type: string }[] | null) ?? [];
            return eds.length === 0 || eds.every(e => e.type === "original");
          }))
      : Promise.resolve([]),
  ]);

  // ── Phase 1: Always-needed (identity block, badges, follow button) ──────────
  const [
    availableWorks,
    portfolioCountResult,
    hasSoldWorkResult,
    alreadyFollowing,
    ownerProjects,
    followsData,
    collectionWorks,
    profileOpportunities,
    profileCampaigns,
    viewerRoleResult,
    sharePortfolioImages,
    affiliations,
  ] = await Promise.all([
    // Available works: always needed for "X works available" badge
    availableWorksPromise,
    // Cheap count for portfolio badge when full images not loaded
    isArtistProfile
      ? supabase
          .from("artworks")
          .select("id", { count: "exact", head: true })
          .eq("profile_id", profile.id)
          .eq("creator_id", profile.id)
          .eq("current_owner_id", profile.id)
          .eq("hide_from_archive", false)
      : Promise.resolve({ count: 0 }),
    // Cheap check for "Collected" badge
    isArtistProfile
      ? supabase
          .from("artworks")
          .select("id", { count: "exact", head: true })
          .eq("creator_id", profile.id)
          .neq("current_owner_id", profile.id)
          .limit(1)
      : Promise.resolve({ count: 0 }),
    user && !isOwner ? isFollowing(user.id, profile.id) : Promise.resolve(false),
    // Owner's projects: needed for CreateUpdateModal in identity block
    isOwner && isArtistProfile ? getArtistProjects(profile.id) : Promise.resolve([]),
    // Non-artist: followed artists
    !isArtistProfile
      ? supabase
          .from("follows")
          .select("following_id")
          .eq("follower_id", profile.id)
          .then(async ({ data: follows }) => {
            const ids = (follows ?? []).map((f: { following_id: string }) => f.following_id);
            if (ids.length === 0) return [];
            const { data: artists } = await supabase
              .from("profiles")
              .select("id, username, full_name, avatar_url, medium")
              .in("id", ids);
            return (artists ?? []) as Pick<Profile, "id" | "username" | "full_name" | "avatar_url" | "medium">[];
          })
      : Promise.resolve([]),
    // Non-artist: collection
    !isArtistProfile
      ? supabase
          .from("artworks")
          .select("*, creator_profile:creator_id(username, full_name, avatar_url)")
          .eq("current_owner_id", profile.id)
          .order("created_at", { ascending: false })
          .then(({ data }) => data ?? [])
      : Promise.resolve([]),
    // Non-artist: live opportunities
    !isArtistProfile
      ? supabase
          .from("opportunities")
          .select("*")
          .or(`profile_id.eq.${profile.id},organiser_profile_id.eq.${profile.id}`)
          .eq("is_active", true)
          .or(`deadline.gte.${new Date().toISOString().split("T")[0]},deadline.is.null`)
          .order("created_at", { ascending: false })
          .then(({ data }) => (data ?? []) as Opportunity[])
      : Promise.resolve([] as Opportunity[]),
    // Artist: public campaigns (selected for opportunities)
    isArtistProfile
      ? supabase
          .from("campaigns")
          .select("id, title, slug, landing_page_slug, campaign_start_date, campaign_end_date, location_address, landing_page_config")
          .eq("artist_profile_id", profile.id)
          .eq("is_public", true)
          .order("created_at", { ascending: false })
          .then(({ data }) => data ?? [])
      : Promise.resolve([] as unknown[]),
    // Viewer role for conditional UI — folded into Phase 1 to avoid sequential step
    user && !isOwner
      ? supabase.from("profiles").select("role").eq("id", user.id).single().then(r => r.data?.role ?? null)
      : Promise.resolve(null as string | null),
    // Portfolio images for share picker (artist's own works, any availability, position-ordered)
    isArtistProfile
      ? supabase
          .from("artworks")
          .select("id, url")
          .eq("creator_id", profile.id)
          .eq("current_owner_id", profile.id)
          .eq("hide_from_archive", false)
          .not("url", "is", null)
          .order("position", { ascending: true })
          .limit(3)
          .then(({ data }) => (data ?? []) as { id: string; url: string }[])
      : Promise.resolve([] as { id: string; url: string }[]),
    // Gallery representation and residency participation (186). Joins this wave
    // because representation renders in the header, above the tabs.
    isArtistProfile
      ? getArtistAffiliations(profile.id)
      : Promise.resolve({ representation: [], participation: [], membership: [], education: [] }),
  ]);

  const viewerRole: string | null = viewerRoleResult;
  const viewerIsArtist = viewerRole === "artist" || viewerRole === "owner";

  // ── Messaging relationship check — artists may only message users they
  // have a relationship with (follower, applied-to, or saved-opportunity).
  // Non-artist roles can always message, and artist-to-artist is open — the
  // gate only applies when an artist reaches out to a patron or partner.
  const profileIsArtist = profile.role === "artist" || profile.role === "owner";
  let canMessageProfile = canMessage; // default: logged in + not self
  if (canMessage && viewerIsArtist && !profileIsArtist) {
    // Run the three relationship checks concurrently
    const [followRes, appliedRes, savedRes] = await Promise.all([
      supabase
        .from("follows")
        .select("id")
        .eq("follower_id", profile.id)
        .eq("following_id", user!.id)
        .maybeSingle(),
      supabase
        .from("opportunity_applications")
        .select("id, opportunities!inner(profile_id)")
        .eq("artist_id", user!.id)
        .eq("opportunities.profile_id", profile.id)
        .limit(1)
        .maybeSingle(),
      supabase
        .from("saved_opportunities")
        .select("id, opportunities!inner(profile_id)")
        .eq("user_id", user!.id)
        .eq("opportunities.profile_id", profile.id)
        .limit(1)
        .maybeSingle(),
    ]);
    canMessageProfile = !!(followRes.data || appliedRes.data || savedRes.data);
  }
  // Messaging is closed to under-18s; their page keeps no message or enquire button.
  if (profile.is_minor) canMessageProfile = false;

  // ── Partner trust signals (partner profiles only) ──────────────────────────
  // Application rows aren't publicly readable under RLS, but aggregate counts
  // and the identities of publicly selected artists are the partner page's
  // trust content — resolved server-side via the admin client, never sent raw.
  let partnerListedCount = 0;
  let partnerPastOpps: PastOpportunityRow[] = [];
  let partnerArtists: ArtistTileData[] = [];
  let partnerSelectedTotal = 0;
  // Galleries and residency programmes only. Every other category keeps no
  // roster (186), so this comes back empty and the section does not render.
  let partnerRoster: OrgRoster = { relationship: null, artists: [] };
  let partnerOwners: PublicOwner[] = [];
  let partnerRegionLink: { slug: string; name: string } | null = null;
  let partnerRegionArtists: Array<{ artist: ProfileWithImage; location: string | null }> = [];
  let partnerFollowerCount: number | null = null;
  if (!isArtistProfile && profile.role === "partner") {
    partnerRoster = await getOrgRoster(profile.id);
    // Owners already on the roster appear there, so they aren't shown twice.
    partnerOwners = (await getPublicOrgOwners(profile.id)).filter(
      (o) => !partnerRoster.artists.some((a) => a.id === o.id),
    );
    const adminDb = createAdminClient();
    const todayStr = new Date().toISOString().split("T")[0];
    const isRegionalArtsBody =
      (profile as Profile & { org_category?: string | null }).org_category === "regional_arts_org" &&
      !!profile.region_id;
    const [listedRes, pastRes, appsRes, rosterRes, regionRes, regionArtistsRes, regionCities] = await Promise.all([
      supabase
        .from("opportunities")
        .select("id", { count: "exact", head: true })
        .or(`profile_id.eq.${profile.id},organiser_profile_id.eq.${profile.id}`)
        .eq("status", "published"),
      supabase
        .from("opportunities")
        .select("id, slug, title, type, deadline, featured_image_url")
        .or(`profile_id.eq.${profile.id},organiser_profile_id.eq.${profile.id}`)
        .eq("status", "published")
        .lt("deadline", todayStr)
        .order("deadline", { ascending: false })
        .limit(8),
      adminDb
        .from("opportunity_applications")
        .select("artist_id, opportunity_id, opportunities!inner(profile_id)")
        .eq("opportunities.profile_id", profile.id)
        .in("status", ["selected", "approved_pending_assets", "production_ready"]),
      getOrgRoster(profile.id),
      // Only an arts body links out to its region. No other category has any
      // relationship to the artists who work there.
      (profile as Profile & { org_category?: string | null }).org_category ===
        "regional_arts_org" && profile.region_id
        ? supabase
            .from("regions")
            .select("slug, name")
            .eq("id", profile.region_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      // The region's artists, for the strip. Fetched wide and ranked below,
      // because "most complete" is not something the query can order by.
      isRegionalArtsBody
        ? supabase
            .from("profiles")
            .select(
              "id, username, full_name, bio, avatar_url, featured_image_url, medium, city, city_id, country, is_patronage_supported, open_for_commissions"
            )
            .eq("region_id", profile.region_id!)
            .eq("is_active", true)
            .in("role", ["artist", "owner"])
            .eq("is_minor", false)
            .limit(60)
        : Promise.resolve({ data: [] }),
      isRegionalArtsBody ? getCitiesForRegion(profile.region_id!) : Promise.resolve([]),
    ]);
    partnerRoster = rosterRes;
    // Only the organisation itself sees how many follow it (016: never public).
    if (isOwner) {
      const { count } = await supabase
        .from("follows")
        .select("id", { count: "exact", head: true })
        .eq("following_id", profile.id);
      partnerFollowerCount = count ?? 0;
    }
    partnerRegionLink = (regionRes.data as { slug: string; name: string } | null) ?? null;
    if (partnerRegionLink) {
      const cityNameById = new Map(regionCities.map((c) => [c.id, c.name]));
      const regionName = partnerRegionLink.name;
      partnerRegionArtists = ((regionArtistsRes.data ?? []) as unknown as ProfileWithImage[])
        .map((a) => ({ ...a, primary_image_url: (a as { featured_image_url?: string | null }).featured_image_url ?? null }))
        .filter(isPresentable)
        .sort(byCompleteness)
        .slice(0, 6)
        .map((artist) => ({ artist, location: regionalTownLabel(artist, regionName, cityNameById) }));
    }
    partnerListedCount = listedRes.count ?? 0;
    const apps = (appsRes.data ?? []) as unknown as Array<{ artist_id: string; opportunity_id: string }>;
    const selectedByOpp = new Map<string, number>();
    for (const a of apps) {
      selectedByOpp.set(a.opportunity_id, (selectedByOpp.get(a.opportunity_id) ?? 0) + 1);
    }
    partnerPastOpps = ((pastRes.data ?? []) as Array<{ id: string; slug: string | null; title: string; type: string; deadline: string | null; featured_image_url: string | null }>)
      .map((o) => ({ ...o, selectedCount: selectedByOpp.get(o.id) ?? 0 }));
    const artistIds = [...new Set(apps.map((a) => a.artist_id))];
    partnerSelectedTotal = artistIds.length;
    if (artistIds.length > 0) {
      const { data: selectedArtists } = await adminDb
        .from("profiles")
        .select("id, username, full_name, avatar_url, medium")
        .in("id", artistIds.slice(0, 12));
      partnerArtists = (selectedArtists ?? []) as ArtistTileData[];
    }
  }

  // ── Resolve campaign hero images ──────────────────────────────────────────
  const rawCampaigns = profileCampaigns as Array<{
    id: string;
    title: string;
    slug: string;
    landing_page_slug: string | null;
    campaign_start_date: string | null;
    campaign_end_date: string | null;
    location_address: string | null;
    landing_page_config: Record<string, unknown> | null;
  }>;

  const heroWorkIds = rawCampaigns
    .map((c) => (c.landing_page_config as { hero_work_id?: string } | null)?.hero_work_id)
    .filter((id): id is string => !!id);

  const heroImages =
    heroWorkIds.length > 0
      ? await supabase
          .from("artworks")
          .select("id, url")
          .in("id", heroWorkIds)
          .then(({ data }) => data ?? [])
      : [];

  const heroImageMap = Object.fromEntries(heroImages.map((img: { id: string; url: string | null }) => [img.id, img.url]));

  const resolvedCampaigns: import("@/components/profile/CampaignsSection").CampaignForProfile[] = rawCampaigns.map((c) => {
    const heroWorkId = (c.landing_page_config as { hero_work_id?: string } | null)?.hero_work_id ?? null;
    return {
      id: c.id,
      title: c.title,
      slug: c.slug,
      landing_page_slug: c.landing_page_slug,
      campaign_start_date: c.campaign_start_date,
      campaign_end_date: c.campaign_end_date,
      location_address: c.location_address,
      hero_image_url: heroWorkId ? (heroImageMap[heroWorkId] ?? null) : null,
    };
  });

  // ── Phase 2 results — started before Phase 1 above; by now the queries have
  // been running concurrently with Phase 1, so this await is (near) free.
  const [portfolioImages, studioUpdates, tabProjects, soldWorks, creativeWorks, rawAchievements, supportTiers, collaboratedWorks, featuredBlogPost, artworkEditionsData, artistCollectionWorks, seriesRaw, seriesArtworkIdsRaw, featuredSoldWorks] = await phase2Promise;

  // Enrich achievements with organiser profile slugs so the CV tab can link them.
  let achievements: ProfileAchievement[] = rawAchievements as ProfileAchievement[];
  const achOppIds = (rawAchievements as ProfileAchievement[]).map((a) => a.opportunity_id).filter((id): id is string => !!id);
  if (achOppIds.length > 0) {
    const { data: oppOrgs } = await supabase
      .from("opportunities")
      .select("id, organiser_profile_id")
      .in("id", achOppIds);
    const orgProfileIds = [...new Set((oppOrgs ?? []).map((o: { id: string; organiser_profile_id: string | null }) => o.organiser_profile_id).filter((id): id is string => !!id))];
    let usernameById = new Map<string, string>();
    if (orgProfileIds.length > 0) {
      const { data: orgProfiles } = await supabase.from("profiles").select("id, username").in("id", orgProfileIds);
      usernameById = new Map((orgProfiles ?? []).map((p: { id: string; username: string }) => [p.id, p.username]));
    }
    const slugByOppId = new Map((oppOrgs ?? []).map((o: { id: string; organiser_profile_id: string | null }) => [o.id, o.organiser_profile_id ? (usernameById.get(o.organiser_profile_id) ?? null) : null]));
    achievements = (rawAchievements as ProfileAchievement[]).map((a) => ({
      ...a,
      organisation_slug: a.opportunity_id ? (slugByOppId.get(a.opportunity_id) ?? null) : null,
    }));
  }

  // Build map: artworks.id → listed editions sorted by sort_order
  const artworkEditionsMap: Record<string, EditionOption[]> = {};
  for (const ed of artworkEditionsData as Array<{ work_id: string; id: string; listed: boolean | null; sort_order: number | null } & EditionOption>) {
    if (ed.listed === false) continue;
    if (!artworkEditionsMap[ed.work_id]) artworkEditionsMap[ed.work_id] = [];
    artworkEditionsMap[ed.work_id].push(ed as EditionOption);
  }
  for (const key of Object.keys(artworkEditionsMap)) {
    artworkEditionsMap[key].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }

  // Attach editions to each available work
  const enrichedAvailableWorks = (availableWorks as Artwork[]).map((w) => ({
    ...w,
    editions: artworkEditionsMap[w.id] ?? [],
  }));

  // Merge: owner gets projects from phase 1 (for modal), others from phase 2
  const artistProjects = ownerProjects.length > 0 ? ownerProjects : tabProjects;
  // Regions for an event's location in the owner's update composer (227).
  const ownerRegions = isOwner ? (await getRegions()).map((r) => ({ id: r.id, name: r.name })) : [];

  // Incomplete profiles don't expose available works to the public.
  const publicAvailableWorks = (isOwner || isProfileComplete(profile) ? enrichedAvailableWorks : []) as Artwork[];

  // The archive is the complete record — every work, availability shown as a
  // chip. Only works represented by a series card are folded away.
  const seriesArtworkIdSet = new Set(seriesArtworkIdsRaw as string[]);
  const images = (portfolioImages as Artwork[]).filter(
    (img) => !seriesArtworkIdSet.has(img.id)
  );

  // Privacy toggles from Settings (PrivacySection) — visitors only; the owner
  // always sees their own profile in full. Null means never set → shown.
  const showFollows = isOwner || (profile.show_follows ?? true);
  const showTaste = isOwner || (profile.show_taste ?? true);
  const showLocation = isOwner || (profile.show_location ?? true);

  const followingArtists = showFollows ? (followsData as ArtistTileData[]) : [];

  // Patron collection tiles — public works only, prices never shown
  const publicCollectionWorks = !isArtistProfile
    ? (collectionWorks as (Artwork & { creator_profile: { username: string; full_name: string | null; avatar_url: string | null } | null })[])
        .filter((w) => w.collection_visible)
    : [];
  const showPatronCollection = (profile.collection_public ?? true) && publicCollectionWorks.length > 0;
  const patronCollectedWorks: CollectedWorkTile[] = publicCollectionWorks.map((w) => ({
    id: w.id,
    url: w.url,
    title: w.title,
    artistName: w.creator_profile?.full_name ?? w.creator_profile?.username ?? null,
    href: w.creator_profile
      ? `/${w.creator_profile.username}/works/${(w as Artwork & { slug?: string | null }).slug ?? w.id}`
      : null,
  }));

  // Use full data when loaded; fall back to cheap counts for tabs that skip full fetches
  const portfolioCount = (portfolioCountResult as { count: number | null }).count ?? 0;
  const hasSoldWork = ((hasSoldWorkResult as { count: number | null }).count ?? 0) > 0;
  const isCollected = isArtistProfile && (hasSoldWork || soldWorks.length > 0);

  const imagesCount = images.length > 0 ? images.length : portfolioCount;
  const worksCount = isArtistProfile ? publicAvailableWorks.length + imagesCount : 0;
  const profileBadges = isArtistProfile
    ? computeBadges(
        { ...profile, received_grants: profile.received_grants ?? [] },
        worksCount,
        isCollected
      )
    : null;

  const displayName = profile.full_name ?? profile.username;

  // Private supporter (migration 170): mask identity for everyone but the
  // owner — cover, name, bio, links, collection. Following stays public.
  const maskPatron =
    !isArtistProfile &&
    profile.role !== "partner" &&
    !!profile.private_supporter &&
    !isOwner;
  const publicDisplayName = maskPatron ? "Private supporter" : displayName;

  // Support surfaces only exist for visitors when there's something to buy —
  // enabled with zero active tiers stays owner-only.
  const hasActiveTiers = (supportTiers as SupportTier[]).some((t) => t.is_active);
  const showSupport = profile.support_enabled && hasActiveTiers && !isOwner;

  const exhibitions = (profile.exhibition_history ?? []) as ExhibitionEntry[];
  const bibliography = (profile.press_bibliography ?? []) as BibliographyEntry[];

  // Build discipline labels for JSON-LD jobTitle
  const jsonLdDisciplines = profile.disciplines?.length
    ? profile.disciplines.map((d) => DISCIPLINE_LABELS[d] ?? d)
    : (isArtistProfile || profile.role === "partner" || showTaste ? (profile.medium ?? []) : []);

  const profileUrl = `https://patronage.nz/${profile.username}`;
  const sameAs = [
    ...(profile.website_url ? [profile.website_url] : []),
    ...(profile.instagram_handle ? [`https://instagram.com/${profile.instagram_handle}`] : []),
  ];
  const isOrgProfile = profile.role === "partner";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        // A partner (gallery, council, regional or local-board arts body) is
        // an organisation, not a person — Person here was misdescribing every
        // org profile's structured data.
        "@type": isOrgProfile ? "Organization" : "Person",
        "@id": profileUrl,
        name: publicDisplayName,
        url: profileUrl,
        ...(!maskPatron && profile.avatar_url && {
          [isOrgProfile ? "logo" : "image"]: profile.avatar_url,
        }),
        ...(!maskPatron && profile.bio && { description: stripRichText(profile.bio) }),
        ...(!maskPatron && !isOrgProfile && jsonLdDisciplines.length > 0 && {
          jobTitle: jsonLdDisciplines.join(", "),
          knowsAbout: jsonLdDisciplines,
        }),
        ...(!maskPatron && (isArtistProfile || isOrgProfile || showLocation) && profile.country && {
          address: {
            "@type": "PostalAddress",
            addressCountry: profile.country,
          },
        }),
        ...(!maskPatron && sameAs.length > 0 && { sameAs }),
      },
      ...(isArtistProfile ? [{
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Artists", item: "https://patronage.nz/artists" },
          { "@type": "ListItem", position: 2, name: displayName, item: profileUrl },
        ],
      }] : []),
    ],
  };

  return (
    <div className="max-w-[1600px] mx-auto">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProfileViewLogger
        profileId={profile.id}
        username={profile.username}
        isOwner={isOwner}
        role={profile.role}
        unclaimed={profile.account_status === "shadow"}
      />

      {/* ══ v2 Artist header — full-bleed cover with overlaid name,
             action bar, bio + selected press. No tabs, no avatar block. ══ */}
      {isArtistProfile && (() => {
        const shareImageOptions = [
          ...(profile.avatar_url ? [{ url: profile.avatar_url, label: "Avatar" }] : []),
          ...sharePortfolioImages.slice(0, 3).map((w, i) => ({ url: w.url!, label: `Work ${i + 1}` })),
        ];
        const sharePayload = {
          type: "profile" as const,
          title: displayName,
          sub: [DISCIPLINE_LABELS[profile.disciplines?.[0] ?? ""] ?? profile.disciplines?.[0]?.replace(/_/g, " "), profile.city ?? profile.country].filter(Boolean).join(" · "),
          price: null,
          tag: "ARTIST",
          handle: `@${profile.username}`,
          imageUrl: profile.avatar_url,
          shareUrl: `https://patronage.nz/${profile.username}`,
          imageOptions: shareImageOptions.length > 1 ? shareImageOptions : undefined,
        };
        const disciplineLabels = profile.disciplines?.length
          ? profile.disciplines.map((d) => DISCIPLINE_LABELS[d] ?? d)
          : (profile.medium ?? []);
        const COUNTRY_FULL: Record<string, string> = { NZ: "New Zealand", AUS: "Australia", UK: "United Kingdom", US: "United States", EU: "Europe" };
        const locLabel = [
          (profile as Profile & { city?: string | null }).city,
          profile.country && profile.country !== "Global" ? COUNTRY_FULL[profile.country] ?? profile.country : null,
        ].filter(Boolean).join(", ");
        const pressItems = bibliography.slice(0, 2);
        const showBlogCard = !!featuredBlogPost && (isOwner || !profile.hide_blog_card);
        // First sentence of the artist's own commission note, for the intro card.
        const commissionLead = profile.commission_info
          ? stripRichText(profile.commission_info).split(/(?<=[.!?])\s/)[0]?.slice(0, 180) ?? null
          : null;
        // Only split into two columns when the aside actually has content —
        // otherwise a short or line-broken bio sits beside a dead half-page.
        const hasAside = showBlogCard || pressItems.length > 0 || !!profile.open_for_commissions;
        const hasBadges = !!profileBadges && (profileBadges.verified || profileBadges.exhibited || profileBadges.grantRecipient || profileBadges.collected);
        const profileSections = [
          { id: "work", label: "Work" },
          ...(publicAvailableWorks.length > 0 ? [{ id: "available", label: "Available" }] : []),
          ...(profile.open_for_commissions ? [{ id: "commissions", label: "Commissions" }] : []),
          { id: "cv", label: "CV" },
          ...(resolvedCampaigns.length > 0 || studioUpdates.length > 0 ? [{ id: "updates", label: "From the studio" }] : []),
          ...(showSupport || isOwner ? [{ id: "support", label: "Support" }] : []),
        ];
        return (
          <>
            {/* Cover — LCP element, unlettered. Identity sits below it on paper. */}
            <div className="relative h-[200px] w-full overflow-hidden sm:h-[300px]">
              {profile.featured_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.featured_image_url}
                  alt={`${displayName} cover`}
                  fetchPriority="high"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ objectPosition: `center ${profile.banner_focus_y ?? 50}%` }}
                />
              ) : (
                <div className="absolute inset-0" style={{ background: getBannerGradient(profile.username) }} />
              )}
            </div>

            {/* Identity: portrait over the cover edge, name, meta, badges; actions right */}
            <div className="border-b border-border px-4 pb-[26px] sm:px-6 lg:px-12">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-7">
                {profile.avatar_url && (
                  <div className="relative -mt-12 h-24 w-24 shrink-0 overflow-hidden border-4 border-background bg-background sm:-mt-14 sm:h-[120px] sm:w-[120px]">
                    <Image src={profile.avatar_url} alt={displayName} fill className="object-cover" sizes="120px" />
                  </div>
                )}
                <div className={`min-w-0 flex-1 ${profile.avatar_url ? "lg:pt-5" : "pt-6"}`}>
                  <Link href="/artists" className="t-section-label mb-1.5 inline-block hover:text-foreground">
                    ← Artists
                  </Link>
                  <h1 className="text-[40px] font-normal leading-[44px] tracking-[-0.03em] sm:text-[56px] sm:leading-[60px]">{displayName}</h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[14px] text-[color:var(--ink3)]">
                    {locLabel && <span>{locLabel}</span>}
                    {locLabel && disciplineLabels.length > 0 && <span aria-hidden>·</span>}
                    {disciplineLabels.length > 0 && <span>{disciplineLabels.join(" · ")}</span>}
                    {profile.open_for_commissions && (
                      <>
                        <span aria-hidden>·</span>
                        <a href="#commissions" className="flex items-center gap-[7px] text-[color:var(--brand)]">
                          <span className="h-[7px] w-[7px] bg-[color:var(--brand)]" />
                          Open for commissions
                        </a>
                      </>
                    )}
                    <span className="text-[13px]">@{profile.username}</span>
                  </div>
                  {(affiliations.representation.length > 0 || affiliations.membership.length > 0) && (
                    <p className="mt-1 text-[13px] text-[color:var(--ink3)]">
                      {affiliations.representation.length > 0 && (
                        <>
                          Represented by{" "}
                          {affiliations.representation.map((org, i) => (
                            <span key={org.username}>
                              {i > 0 && (i === affiliations.representation.length - 1 ? " and " : ", ")}
                              <Link href={`/${org.username}`} className="text-foreground underline decoration-[color:var(--border-mid)] underline-offset-[3px] hover:decoration-foreground">
                                {org.name}
                              </Link>
                            </span>
                          ))}
                        </>
                      )}
                      {affiliations.representation.length > 0 && affiliations.membership.length > 0 && " · "}
                      {affiliations.membership.length > 0 && (
                        <>
                          Member of{" "}
                          {affiliations.membership.map((org, i) => (
                            <span key={org.username}>
                              {i > 0 && (i === affiliations.membership.length - 1 ? " and " : ", ")}
                              <Link href={`/${org.username}`} className="text-foreground underline decoration-[color:var(--border-mid)] underline-offset-[3px] hover:decoration-foreground">
                                {org.name}
                              </Link>
                            </span>
                          ))}
                        </>
                      )}
                    </p>
                  )}
                  {hasBadges && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      {profileBadges!.verified && <span className="badge badge-verified">Verified</span>}
                      {profileBadges!.exhibited && <span className="badge badge-exhibited">Exhibited</span>}
                      {profileBadges!.grantRecipient && <span className="badge badge-grant">Grant recipient</span>}
                      {profileBadges!.collected && <span className="badge badge-exhibited">Collected</span>}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:pt-6">
                  {isOwner && (
                    <Link href="/studio" className="btn btn-outline">
                      Edit profile
                    </Link>
                  )}
                  {isOwner && (
                    <LazyCreateUpdateModal
                      profileId={profile.id}
                      label="Post a studio update"
                      projects={artistProjects.map((p) => ({ id: p.id, title: p.title }))}
                      regions={ownerRegions}
                      defaultRegionId={profile.region_id}
                      canPostEvent={!profile.is_minor}
                    />
                  )}
                  {!isOwner && (
                    <>
                      {canMessageProfile ? (
                        <MessageButton otherUserId={profile.id} />
                      ) : user && viewerIsArtist && !profile.is_minor ? (
                        <span className="max-w-[220px] text-xs leading-snug text-muted-foreground">
                          Message {displayName} once they follow you — share your profile link to connect.
                        </span>
                      ) : null}
                    </>
                  )}
                  <span aria-hidden className="mx-1 hidden h-[22px] w-px bg-border sm:block" />
                  {profile.website_url && (
                    <TrackedLink
                      href={profile.website_url}
                      profileId={profile.id}
                      username={profile.username}
                      eventType="website_click"
                      className="ui-sq"
                      aria-label="Website"
                    >
                      <Globe className="h-4 w-4" />
                    </TrackedLink>
                  )}
                  {profile.instagram_handle && (
                    <a
                      href={`https://instagram.com/${profile.instagram_handle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ui-sq"
                      aria-label={`Instagram @${profile.instagram_handle}`}
                    >
                      <Instagram className="h-4 w-4" />
                    </a>
                  )}
                  {profile.cv_url && (
                    <TrackedLink
                      href={profile.cv_url}
                      profileId={profile.id}
                      username={profile.username}
                      eventType="cv_click"
                      className="ui-sq !w-auto px-2.5 text-[13px]"
                      aria-label="Download CV"
                    >
                      CV
                    </TrackedLink>
                  )}
                  {!isOwner && !profile.is_minor && (
                    <SaveToBoard itemType="artist" itemId={profile.id} isAuthenticated={!!user} className="ui-sq" />
                  )}
                  <ShareTrigger variant="icon" className="ui-sq" payload={sharePayload} />
                </div>
              </div>
            </div>

            {/* Section nav — sticky; carries Follow and Support */}
            <ProfileSectionNav sections={profileSections}>
              {!isOwner && !profile.is_minor && (
                <FollowButton followingId={profile.id} initialIsFollowing={alreadyFollowing} isAuthenticated={!!user} />
              )}
              {showSupport && (
                <a href="#support" className="btn btn-primary !h-8">
                  Support {displayName}
                </a>
              )}
            </ProfileSectionNav>

            {/* Intro: bio left; commission, featured and press right */}
            {(profile.bio || hasAside) && (
              <div className="border-b border-border px-4 py-10 sm:px-6 lg:px-12">
                <div className={`grid items-start gap-10 ${hasAside ? "lg:grid-cols-[3fr_2fr] lg:gap-[72px]" : ""}`}>
                  <div>
                    {profile.is_patronage_supported && (
                      <p className="mb-2 text-[13px] text-[color:var(--ink3)]">With Patronage</p>
                    )}
                    {profile.bio && (
                      <ReadMore lines={6} className="max-w-[62ch] whitespace-pre-wrap text-[17px] leading-[28px] text-[#292524] sm:text-[19px] sm:leading-[31px]">
                        <RichText text={profile.bio} />
                      </ReadMore>
                    )}
                    {publicAvailableWorks.length > 0 && (
                      <p className="mt-3.5">
                        <a href="#available" className="text-[13px] text-[color:var(--ink3)] underline underline-offset-[3px] hover:text-foreground">
                          {publicAvailableWorks.length} work{publicAvailableWorks.length !== 1 ? "s" : ""} available
                        </a>
                      </p>
                    )}
                  </div>
                  {hasAside && (
                    <div className="flex flex-col gap-5">
                      {profile.open_for_commissions && (
                        <aside className="border border-border bg-white p-5">
                          <div className="flex items-center gap-2 text-[13px] text-[color:var(--brand)]">
                            <span className="h-[7px] w-[7px] bg-[color:var(--brand)]" />
                            Currently accepting commissions
                          </div>
                          {commissionLead && <div className="mt-2 text-[15px] leading-[22px]">{commissionLead}</div>}
                          <div className="mt-3.5 flex items-center gap-3">
                            {!isOwner && !profile.is_minor && (
                              <MessageButton otherUserId={profile.id} label="Enquire" variant="solid" />
                            )}
                            <a href="#commissions" className="text-[13px] underline underline-offset-[3px] text-[color:var(--ink2)] hover:text-foreground">
                              How it goes
                            </a>
                          </div>
                        </aside>
                      )}
                      {showBlogCard && (
                        <div className="space-y-1">
                          {!profile.hide_blog_card && (
                            <Link
                              href={`/blog/${featuredBlogPost.slug}`}
                              className="group flex items-center gap-3.5 border border-border bg-white px-4 py-3.5 transition-colors hover:border-foreground"
                            >
                              {featuredBlogPost.image_url && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={featuredBlogPost.image_url} alt="" className="block w-auto shrink-0" style={{ height: "48px" }} />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-[12px] text-[color:var(--ink3)]">Featured on Patronage</p>
                                <p className="line-clamp-2 text-[14px] font-medium leading-[19px] underline-offset-2 group-hover:underline">
                                  {featuredBlogPost.title}
                                </p>
                              </div>
                              <span className="shrink-0 text-[color:var(--fg-subtle)] group-hover:text-foreground">→</span>
                            </Link>
                          )}
                          {isOwner && <HideBlogCardToggle hidden={profile.hide_blog_card} />}
                        </div>
                      )}
                      {pressItems.length > 0 && (
                        <div>
                          <h2 className="t-section-label mb-2.5">Selected press</h2>
                          <div className="flex flex-col gap-3">
                            {pressItems.map((item, i) => (
                              <div key={i}>
                                <div className="text-[16px] italic leading-[22px]">
                                  {item.link ? (
                                    <a href={item.link} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                                      &ldquo;{item.title}&rdquo;
                                    </a>
                                  ) : (
                                    <>&ldquo;{item.title}&rdquo;</>
                                  )}
                                </div>
                                <div className="text-[12px] text-[color:var(--ink3)]">{[item.publication, item.date].filter(Boolean).join(" · ")}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* ── v2 partner / patron profiles — full-width sections, own padding
             (brief: design_handoff_partner_patron_profiles) ── */}
      {!isArtistProfile && (profile.role === "partner" ? (
        <PartnerProfileView
          profile={profile}
          displayName={displayName}
          isOwner={isOwner}
          canMessage={canMessageProfile}
          messageHint={user && viewerIsArtist && !profile.is_minor && !canMessageProfile
            ? `You can message ${displayName} once you've saved or applied to one of their opportunities.`
            : undefined}
          isAuthenticated={!!user}
          verified={!!(profile.bio && profile.avatar_url) && profile.account_status !== "shadow"}
          unclaimed={profile.account_status === "shadow"}
          activeOpps={profileOpportunities}
          pastOpps={partnerPastOpps}
          commissionedArtists={partnerArtists}
          listedCount={partnerListedCount}
          selectedTotal={partnerSelectedTotal}
          roster={partnerRoster}
          owners={partnerOwners}
          regionLink={partnerRegionLink}
          regionArtists={partnerRegionArtists}
          alreadyFollowing={alreadyFollowing}
          followerCount={partnerFollowerCount}
        />
      ) : (
        <PatronProfileView
          profile={profile}
          displayName={displayName}
          isOwner={isOwner}
          canMessage={canMessageProfile}
          messageHint={user && viewerIsArtist && !profile.is_minor && !canMessageProfile
            ? `Message ${publicDisplayName} once they follow you — share your profile link to connect.`
            : undefined}
          isAuthenticated={!!user}
          alreadyFollowing={alreadyFollowing}
          followingArtists={followingArtists}
          collectedWorks={patronCollectedWorks}
          showCollection={showPatronCollection}
          privateSupporter={maskPatron}
          showTaste={showTaste}
          showLocation={showLocation}
        />
      ))}

      <div className="px-4 sm:px-6 lg:px-12 space-y-8 sm:space-y-10">

        {/* ── Artist profile: single scrolling page (v2 — no tabs) ──
            Order per the design: selected work + highlights → work & archive
            → CV → support. Anchors keep legacy ?tab= deep links usable. */}
        {isArtistProfile && (
          <div>
            <section id="work" aria-label="Work and archive" className="scroll-mt-28">
              <WorkTab
                portfolioImages={images}
                availableWorks={publicAvailableWorks}
                soldWorks={soldWorks as (Artwork & { owner_profile: { username: string; full_name: string | null } | null })[]}
                collectionWorks={artistCollectionWorks as unknown as (Artwork & { creator_profile: { username: string; full_name: string | null; avatar_url: string | null } | null })[]}
                seriesList={seriesRaw as Array<{ id: string; title: string; slug: string; hero_image_url: string | null; is_featured: boolean; position: number; year?: number; artworkCount: number }>}
                profileId={profile.id}
                username={profile.username}
                artistName={displayName}
                artistAvatarUrl={profile.avatar_url}
                viewerRole={viewerRole}
                isOwner={isOwner}
                hideSoldSection={profile.hide_sold_section}
                displayName={displayName}
                galleryRowHeight={profile.gallery_row_height}
                galleryGutter={profile.gallery_gutter}
                worksRowH={profile.works_row_height}
                worksHGap={profile.works_h_gap}
                worksVGap={profile.works_v_gap}
                worksLastRowAlign={profile.works_last_row_align}
              />
            </section>

            {/* AVAILABLE — what can be bought now, with the reasons to buy here */}
            {publicAvailableWorks.length > 0 && (() => {
              const priced = publicAvailableWorks.filter((w) => !w.hide_price && !w.is_poa && (w.price_cents ?? 0) > 0);
              const min = priced.length ? priced.reduce((a, b) => ((a.price_cents ?? 0) <= (b.price_cents ?? 0) ? a : b)) : null;
              const minLabel = min ? formatPrice(min.price_cents, min.price_currency ?? "NZD", false) : null;
              const n = publicAvailableWorks.length;
              const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
              const countWord = n < words.length ? words[n] : String(n);
              return (
                <section id="available" aria-label="Available work" className="scroll-mt-28 border-t border-border py-10">
                  <div className="mb-[22px] flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                    <div>
                      <p className="t-section-label mb-1">Available</p>
                      <h2 className="text-[30px] font-normal leading-[36px] tracking-[-0.025em] sm:text-[40px] sm:leading-[44px]">
                        {countWord} work{n !== 1 ? "s" : ""}{minLabel ? `, from ${minLabel}` : ""}.
                      </h2>
                    </div>
                    <p className="text-[13px] text-[color:var(--ink3)] sm:text-right">
                      90% goes to the artist · provenance recorded on sale · paid securely by Stripe
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 xl:grid-cols-4">
                    {publicAvailableWorks.map((w) => {
                      const href = `/${profile.username}/works/${(w as Artwork & { slug?: string | null }).slug ?? w.id}`;
                      const price = w.hide_price ? null : formatPrice(w.price_cents, w.price_currency ?? "NZD", !!w.is_poa);
                      const title = w.title?.trim() ? `${w.title.trim()}${w.year ? `, ${w.year}` : ""}` : "Untitled";
                      const mode = (w as Artwork & { acquisition_mode?: string | null }).acquisition_mode;
                      const cta = mode === "make_offer" ? "Make an offer" : mode === "enquire_first" ? "Enquire" : "Buy now";
                      return (
                        <div key={w.id}>
                          <Link href={href} className="block">
                            <div className="flex h-[180px] items-center justify-center bg-[#F0EEEA] p-4 sm:h-[240px] sm:p-5">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={w.thumb_url || w.url} alt={title} className="block max-h-full max-w-full object-contain" />
                            </div>
                            <div className="pt-2.5 text-[14px]">{title}</div>
                            {w.medium && <div className="text-[13px] text-[color:var(--ink3)]">{w.medium}</div>}
                          </Link>
                          <div className="mt-2 flex items-center gap-2">
                            <span className="flex-1 text-[15px]">{price}</span>
                            {!isOwner && (
                              <Link href={href} className="btn btn-primary !h-8 !px-3 text-[13px]">{cta}</Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* COMMISSIONS — the artist's own terms, and how a commission goes here */}
            {profile.open_for_commissions && (
              <section id="commissions" aria-label="Commissions" className="scroll-mt-28 border-t border-border py-10">
                <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-[72px]">
                  <div>
                    <p className="t-section-label mb-1 flex items-center gap-1.5 !text-[color:var(--brand)]">
                      <span className="h-[7px] w-[7px] bg-[color:var(--brand)]" />
                      Currently accepting commissions
                    </p>
                    <h2 className="text-[30px] font-normal leading-[36px] tracking-[-0.025em] sm:text-[40px] sm:leading-[44px]">
                      Work made for you.
                    </h2>
                    {profile.commission_info && (
                      <div className="mt-4 max-w-[56ch] whitespace-pre-wrap text-[16px] leading-[26px] text-[color:var(--ink2)]">
                        <RichText text={profile.commission_info} />
                      </div>
                    )}
                    {!isOwner && !profile.is_minor && (
                      <div className="mt-6 flex gap-2">
                        <MessageButton otherUserId={profile.id} label="Enquire about a commission" variant="solid" />
                      </div>
                    )}
                    {isOwner && <p className="mt-6 text-[13px] text-[color:var(--ink3)]">Visitors see an Enquire button here.</p>}
                  </div>
                  <div>
                    <p className="t-section-label mb-2">How a commission goes</p>
                    <ol>
                      {[
                        "Enquire from this profile or a work",
                        "Agree a price in messages, as an offer you accept",
                        "Follow it being made, update by update",
                        "Pay, and it joins your collection with its record",
                      ].map((s, k) => (
                        <li key={s} className="grid grid-cols-[32px_1fr] border-t border-border py-3 last:border-b">
                          <span className="text-[13px] text-[color:var(--ink3)]">{k + 1}</span>
                          {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </section>
            )}

            <section id="cv" aria-label="CV" className="scroll-mt-28 border-t border-border">
              <div className="grid items-start gap-x-[72px] lg:grid-cols-[minmax(0,1fr)_340px]">
                <CvTab
                  exhibitions={exhibitions}
                  bibliography={bibliography}
                  receivedGrants={profile.received_grants ?? []}
                  achievements={achievements}
                  cvUrl={profile.cv_url}
                  profileId={profile.id}
                  username={profile.username}
                  displayName={displayName}
                  isOwner={isOwner}
                  participation={affiliations.participation}
                  education={profile.education ?? []}
                  schools={affiliations.education}
                />
                {/* Track record — counts the visitor can jump to */}
                {(() => {
                  const years = exhibitions.map((e) => e.year).filter((y): y is number => typeof y === "number" && y > 1900);
                  const since = years.length ? Math.min(...years) : null;
                  const nEx = exhibitions.length;
                  const nThreads = artistProjects.length;
                  const nAvail = publicAvailableWorks.length;
                  if (nEx + nThreads + nAvail === 0) return null;
                  return (
                    <aside className="mb-8 border border-border bg-white p-5 lg:sticky lg:top-[124px] lg:mt-11">
                      <h3 className="t-section-label mb-2.5">Track record</h3>
                      {nEx > 0 && (
                        <div className="text-[22px] leading-7 tracking-[-0.01em]">
                          {nEx} exhibition{nEx !== 1 ? "s" : ""}{since ? ` since ${since}` : ""}.
                        </div>
                      )}
                      <div className="mt-4 grid grid-cols-3 border-t border-foreground">
                        {[
                          [nEx, nEx === 1 ? "exhibition" : "exhibitions", "#cv"],
                          [nThreads, nThreads === 1 ? "studio thread" : "studio threads", "#updates"],
                          [nAvail, "available", "#available"],
                        ].map(([v, l, h]) => (
                          <a key={l as string} href={h as string} className="block pt-3 hover:underline">
                            <b className="block text-[22px] font-normal">{v}</b>
                            <span className="text-[12px] text-[color:var(--ink3)]">{l}</span>
                          </a>
                        ))}
                      </div>
                      {profile.cv_url && (
                        <TrackedLink
                          href={profile.cv_url}
                          profileId={profile.id}
                          username={profile.username}
                          eventType="cv_click"
                          className="btn btn-outline mt-[18px] w-full"
                        >
                          Download CV (PDF)
                        </TrackedLink>
                      )}
                    </aside>
                  );
                })()}
              </div>
            </section>

            {/* Campaigns + studio updates — real feed cards, not a micro-rail */}
            {(resolvedCampaigns.length > 0 || studioUpdates.length > 0) && (
              <section id="updates" aria-label="Studio updates" className="scroll-mt-28 border-t border-border">
                <ProfileUpdatesSection
                  campaigns={resolvedCampaigns}
                  updates={studioUpdates}
                  projects={artistProjects.map((p) => ({ id: p.id, title: p.title, created_at: p.created_at }))}
                  username={profile.username}
                  currentUserId={user?.id}
                  isAdmin={viewerRole === "admin"}
                />
              </section>
            )}

            {(showSupport || isOwner) && (
              <section id="support" aria-label="Support" className="scroll-mt-28 border-t border-border">
                <SupportTab
                  supportEnabled={profile.support_enabled}
                  isOwner={isOwner}
                  artistName={displayName}
                  tiers={supportTiers}
                  userEmail={user?.email ?? undefined}
                  stripeConnected={profile.stripe_connect_status === "enabled"}
                />
              </section>
            )}
          </div>
        )}

        {/* ── Back link — artist profiles only; the partner/patron covers
               carry their own navigation ── */}
        {isArtistProfile && (
          <div className="border-t border-border pt-6 pb-12">
            <Link
              href="/artists"
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              ← Back to artists
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
