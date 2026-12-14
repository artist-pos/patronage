import Link from "next/link";
import { ArtistCard } from "@/components/artists/ArtistCard";
import { computeBadges } from "@/lib/badges";
import { RegionPageView, RegionTrackedArea, RegionTrackedLink } from "@/components/artists/RegionAnalytics";
import { HandleChips } from "@/components/artists/HandleChips";
import { TYPE_LABELS } from "@/lib/opportunity-constants";
import { byCompleteness, isPresentable } from "@/lib/artist-completeness";
import { regionalTownLabel } from "@/lib/region-location";
import { regionFullName } from "@/lib/regions";
import { orgCategory } from "@/lib/org-categories";
import type { City, Region } from "@/types/database";
import type { RegionalPageData } from "@/lib/regions";
import type { Faq, RegionalHubType } from "@/lib/regional-hubs";

interface Props {
  region: Region;
  data: RegionalPageData;
  /** Per-artist counts the badge helper needs. */
  worksCountMap: Map<string, number>;
  collectedSet: Set<string>;
  /** The region's towns, so an artist's town reads as the taxonomy name rather
   *  than whatever they typed. */
  cities: City[];
  /** Hubs with something live in them, for the "open calls in X" links. */
  hubLinks: { typeSlug: RegionalHubType; label: string; count: number }[];
  faqs: Faq[];
}

/**
 * The public page for one region.
 *
 * Written to be worth landing on from a search for "artists in Waikato": who
 * works here, what they make, and what is open nearby.
 */
export function RegionView({ region, data, worksCountMap, collectedSet, cities, hubLinks, faqs }: Props) {
  const { anchorOrg, orgs, artists, opportunities } = data;
  // Organisations with a logo or a description lead as cards; bare sign-ups
  // fold into a handle list, as artists do.
  const shownOrgs = orgs.filter((o) => o.avatar_url || o.bio);
  const settingUp = orgs.filter((o) => !o.avatar_url && !o.bio);
  // Other organisers with something open here who have no page in the region.
  const onPage = new Set([anchorOrg, ...orgs].filter(Boolean).map((o) => (o!.full_name ?? o!.username).toLowerCase()));
  const alsoListing = [...new Map(
    opportunities
      .filter((o) => o.organiser && !onPage.has(o.organiser.toLowerCase()))
      .map((o) => [o.organiser, { name: o.organiser, href: `/opportunities/${o.slug ?? o.id}` }] as const),
  ).values()];
  const fullName = regionFullName(region);

  // Same split as the /artists directory: profiles with a name or image lead as
  // cards, most complete first; bare signups follow as handles.
  const cityNameById = new Map(cities.map((c) => [c.id, c.name]));
  const shown = artists.filter(isPresentable).sort(byCompleteness);
  const recentlyJoined = artists.filter((a) => !isPresentable(a));

  const townLabel = (a: (typeof artists)[number]) =>
    regionalTownLabel(a, region.name, cityNameById);

  const SH = "mb-4 flex items-baseline justify-between gap-3 border-b border-foreground pb-2";
  const LK = "text-[13px] border-b border-[#A8A29E] hover:border-foreground";

  return (
    <div className="mx-auto max-w-[1600px] space-y-14 px-6 pb-20 pt-10 sm:px-12">
      <RegionPageView regionSlug={region.slug} />

      {/* ── Header ── */}
      <header className="space-y-3">
        <nav className="text-xs text-muted-foreground">
          <Link href="/artists" className="transition-colors hover:text-foreground">
            Artists
          </Link>
          <span className="mx-1.5">›</span>
          <span>{region.name}</span>
        </nav>

        <h1 className="max-w-[900px] text-[34px] font-normal leading-[40px] tracking-[-0.015em] sm:text-[44px] sm:leading-[50px]">
          Artists, open calls and grants in {region.name}
        </h1>
        {region.name_maori && region.name_maori !== region.name && (
          <p className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">
            {region.name_maori}
          </p>
        )}

        <p className="max-w-[680px] text-[16px] leading-[26px] text-[#57534E]">
          {artists.length > 0
            ? `${artists.length} artist${artists.length !== 1 ? "s" : ""} working in ${fullName}${
                hubLinks.length > 0
                  ? `, and ${hubLinks.reduce((n, l) => n + l.count, 0)} live opportunities for them`
                  : ""
              }. Browse portfolios and available works.`
            : `No one has listed ${fullName} as their base yet. If you work here, you could be the first.`}
        </p>
      </header>

      {/* ── Anchor organisation ──
          The region's arts body. Featured rather than listed, and deliberately
          not presented as representing anyone: its relationship to artists
          here is geographic. */}
      {anchorOrg && (
        <section>
          <Link
            href={`/${anchorOrg.username}`}
            className="flex flex-col gap-5 border border-border bg-white p-6 transition-colors hover:border-foreground sm:flex-row sm:items-start"
          >
            {anchorOrg.avatar_url && (
              <div className="flex h-[72px] w-[120px] shrink-0 items-center justify-center overflow-hidden border border-border bg-white p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={anchorOrg.avatar_url}
                  alt=""
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <p className="mb-1 text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">
                Arts organisation for {region.name}
              </p>
              <p className="mb-1.5 text-[20px] leading-[26px]">
                {anchorOrg.full_name ?? anchorOrg.username}
              </p>
              {anchorOrg.bio && (
                <p className="line-clamp-3 max-w-[820px] text-[14px] leading-[22px] text-[#57534E]">
                  {anchorOrg.bio}
                </p>
              )}
            </div>
          </Link>
        </section>
      )}

      {/* ── Artists ── */}
      <section>
          <div className={SH}>
            <h2 className="text-[12px] font-medium uppercase tracking-[0.12em]">Artists</h2>
            <Link href="/artists" className={LK}>View all</Link>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {shown.map((artist) => (
              <RegionTrackedArea
                key={artist.id}
                event="regional_page_artist_click"
                regionSlug={region.slug}
                properties={{ artist_username: artist.username }}
              >
                <ArtistCard
                  artist={artist}
                  view="gallery"
                  locationText={townLabel(artist)}
                  badges={computeBadges(
                    {
                      ...artist,
                      received_grants:
                        (artist as { received_grants?: string[] }).received_grants ?? [],
                    },
                    worksCountMap.get(artist.id) ?? 0,
                    collectedSet.has(artist.id)
                  )}
                />
              </RegionTrackedArea>
            ))}
            {shown.length < 4 && (
              <RegionTrackedLink
                href="/auth/signup?role=artist"
                event="regional_page_signup_click"
                regionSlug={region.slug}
                properties={{ cta: "artist_tile" }}
                signupContext={{ source: "regional_page", regionId: region.id }}
                className="flex min-h-[220px] flex-col items-center justify-center gap-1 border border-dashed border-[#C9C4BE] p-6 text-center hover:border-foreground"
              >
                <span className="text-[28px] font-light leading-none text-[color:var(--ink3)]">+</span>
                <span className="text-[16px]">You, if you work here</span>
                <span className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Create your profile</span>
              </RegionTrackedLink>
            )}
          </div>
        </section>

      {recentlyJoined.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">
            Recently joined
          </h2>
          <HandleChips artists={recentlyJoined} />
        </section>
      )}

      {/* ── Organisations based in the region ── */}
      <section>
        <div className={SH}>
          <h2 className="text-[12px] font-medium uppercase tracking-[0.12em]">Organisations in {region.name}</h2>
          <Link href="/partners" className={LK}>For organisations</Link>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {shownOrgs.map((o) => (
            <Link key={o.id} href={`/${o.username}`} className="flex gap-4 border border-border bg-white p-4 transition-colors hover:border-foreground">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-border bg-white p-1">
                {o.avatar_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.avatar_url} alt="" className="max-h-full max-w-full object-contain" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-[16px] leading-[22px]">{o.full_name ?? o.username}</span>
                {orgCategory(o.org_category) && (
                  <span className="mt-0.5 block text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">{orgCategory(o.org_category)?.label}</span>
                )}
                {o.bio && <span className="mt-1 line-clamp-2 block text-[13px] leading-[19px] text-[#57534E]">{o.bio}</span>}
              </span>
            </Link>
          ))}
          {shownOrgs.length < 3 && (
            <Link href="/auth/signup?role=partner" className="flex items-center gap-4 border border-dashed border-[#C9C4BE] p-4 hover:border-foreground">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center text-[24px] font-light text-[color:var(--ink3)]">+</span>
              <span>
                <span className="block text-[16px]">Your organisation, if you&rsquo;re based here</span>
                <span className="mt-0.5 block text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Galleries, societies, clubs, residencies</span>
              </span>
            </Link>
          )}
        </div>
        {alsoListing.length > 0 && (
          <p className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px]">
            <span className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Also listing opportunities here</span>
            {alsoListing.map((a) => (
              <Link key={a.name} href={a.href} className="border-b border-[#A8A29E] hover:border-foreground">{a.name}</Link>
            ))}
          </p>
        )}
        {settingUp.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer list-none text-[13px] text-[color:var(--ink3)] hover:text-foreground">
              Recently joined · {settingUp.length} organisation{settingUp.length === 1 ? "" : "s"} still being set up
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {settingUp.map((o) => (
                <Link key={o.id} href={`/${o.username}`} className="border border-[#D6D3D1] bg-white px-2.5 py-1 text-[13px] hover:border-foreground">@{o.username}</Link>
              ))}
            </div>
          </details>
        )}
      </section>
      {/* ── Live opportunities in the region ── */}
      <section>
        <div className={SH}>
          <h2 className="text-[12px] font-medium uppercase tracking-[0.12em]">Opportunities in {region.name}</h2>
          <Link href="/opportunities" className={LK}>View all</Link>
        </div>
        {opportunities.length > 0 ? (
          <div className="border-t border-border">
            {opportunities.map((o) => {
              const days = daysUntil(o.deadline);
              return (
                <Link
                  key={o.id}
                  href={`/opportunities/${o.slug ?? o.id}`}
                  className="grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-x-5 gap-y-1 border-b border-border py-3.5 hover:bg-[#F5F4F1] sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,280px)]"
                >
                  <span>
                    <b className="block text-[15px] font-medium">
                      {o.deadline ? new Date(`${o.deadline}T12:00:00`).toLocaleDateString("en-NZ", { day: "numeric", month: "short" }) : "Open"}
                    </b>
                    <span className={`text-[12px] ${days !== null && days <= 7 ? "text-[color:var(--amber)]" : "text-[color:var(--ink3)]"}`}>
                      {days === null ? "Any time" : days <= 0 ? "Closes today" : `${days} day${days === 1 ? "" : "s"} left`}
                    </span>
                  </span>
                  <span className="min-w-0 text-[16px] leading-[22px]">
                    {o.title}
                    <small className="block text-[13px] text-[color:var(--ink3)]">{o.organiser}</small>
                  </span>
                  <span className="col-start-2 flex flex-wrap items-baseline gap-2 text-[13px] text-[color:var(--ink3)] sm:col-start-auto">
                    <i className="not-italic text-foreground">{TYPE_LABELS[o.type] ?? o.type}</i>
                    {o.funding_amount ? <span>${o.funding_amount.toLocaleString("en-NZ")}</span> : null}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="text-[14px] text-[color:var(--ink3)]">Nothing open in {region.name} right now.</p>
        )}
        {hubLinks.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            {hubLinks.map((l) => (
              <Link key={l.typeSlug} href={`/opportunities/${l.typeSlug}/${region.slug}`} className={LK}>
                {l.label} in {region.name} ({l.count})
              </Link>
            ))}
          </div>
        )}
      </section>
      {/* ── Questions, answered from the live data and repeated as FAQPage markup ── */}
      <section className="max-w-3xl space-y-5">
        <h2 className="border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">
          Questions
        </h2>
        {faqs.map((f) => (
          <div key={f.q} className="space-y-1">
            <h3 className="text-[16px] font-normal">{f.q}</h3>
            <p className="text-[14px] leading-[22px] text-[#57534E]">{f.a}</p>
          </div>
        ))}
      </section>

      {/* ── CTAs ── */}
      <section className="grid grid-cols-1 border-y border-border sm:grid-cols-2">
        <div className="flex flex-col items-start gap-3 py-6 sm:pr-8">
          <p className="text-[15px] leading-[1.5]">
            Are you an artist working in {region.name}? Create your free Patronage
            profile.
          </p>
          <RegionTrackedLink
            href="/auth/signup?role=artist"
            event="regional_page_signup_click"
            regionSlug={region.slug}
            properties={{ cta: "artist" }}
            signupContext={{ source: "regional_page", regionId: region.id }}
            className="btn btn-primary h-11 px-[18px]"
          >
            Create your profile
          </RegionTrackedLink>
        </div>

        <div className="flex flex-col items-start gap-3 border-t border-border py-6 sm:border-l sm:border-t-0 sm:pl-8">
          <p className="text-[15px] leading-[1.5]">
            Are you an organisation in {region.name}? Partner with us.
          </p>
          <RegionTrackedLink
            href="/auth/signup?role=partner"
            event="regional_page_signup_click"
            regionSlug={region.slug}
            properties={{ cta: "organisation" }}
            signupContext={{ source: "regional_page", regionId: region.id }}
            className="btn btn-outline h-11 px-[18px]"
          >
            Create a partner organisation profile
          </RegionTrackedLink>
        </div>
      </section>

      <div className="border-t border-border pt-6">
        <Link
          href="/artists"
          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          ← All artists
        </Link>
      </div>
    </div>
  );
}

/** Whole days until the end of a deadline day; null when there is none. */
function daysUntil(deadline: string | null): number | null {
  return deadline ? Math.ceil((new Date(`T23:59:59`).getTime() - Date.now()) / 86_400_000) : null;
}
