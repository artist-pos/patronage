import { Suspense } from "react";
import Link from "next/link";
import { getProfiles, getProfileById } from "@/lib/profiles";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getCachedDirectoryData } from "@/lib/artists-directory";
import { HandleChips } from "@/components/artists/HandleChips";
import { byCompleteness, isPresentable } from "@/lib/artist-completeness";
import { ArtistCard, type WorkPreview } from "@/components/artists/ArtistCard";
import { ArtistFilters } from "@/components/artists/ArtistFilters";
import { ArtistSpotlightHero } from "@/components/artists/ArtistSpotlightHero";
import { AdminSpotlightMenu } from "@/components/artists/AdminSpotlightMenu";
import { computeBadges } from "@/lib/badges";
import { DISCIPLINE_OPTIONS } from "@/lib/disciplines";
import { ArtistDirectorySignupTrigger } from "@/components/artists/ArtistDirectorySignupTrigger";
import type { CountryEnum, CareerStageEnum, DisciplineEnum, ProfileWithImage } from "@/types/database";

export const metadata = {
  title: "Artists",
  description: "Browse verified New Zealand and Australian artists.",
  alternates: { canonical: "https://patronage.nz/artists" },
};

interface PageProps {
  searchParams: Promise<{ country?: string; stage?: string; discipline?: string; commissions?: string }>;
}

// Directory card (R11 Artists board, built on the production portrait card):
// the artist's work large in a 4:5 frame, then name, place, commission status
// and up to two discipline tags. Plain <img>: variable-ratio artwork.
function WorkCard({ artist, works }: { artist: ProfileWithImage; works: WorkPreview[] }) {
  const name = artist.full_name ?? artist.username;
  const place = [artist.city, artist.country].filter(Boolean).join(", ");
  const disciplines = (artist.medium ?? []).slice(0, 2);
  const cover = works[0];
  return (
    <Link href={`/${artist.username}`} className="group flex h-full flex-col border border-border bg-white transition-colors hover:border-border-mid">
      <div className="relative aspect-[4/5] overflow-hidden bg-[#F0EFEC]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover.src}
          alt={cover.title ?? `Work by ${name}`}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
      <div className="px-3.5 pb-3.5 pt-3">
        <p className="truncate text-[17px] leading-tight tracking-[-0.01em] group-hover:underline group-hover:decoration-[color:var(--border-mid)] group-hover:underline-offset-4">{name}</p>
        {(place || artist.open_for_commissions) && (
          <div className="mt-1 flex min-w-0 items-center gap-2.5 text-[13px]">
            {place && <span className="truncate text-ink3">{place}</span>}
            {artist.open_for_commissions && (
              <span className="flex shrink-0 items-center gap-1.5 text-brand">
                <span className="h-1.5 w-1.5 bg-brand" />
                Open for commissions
              </span>
            )}
          </div>
        )}
        {disciplines.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {disciplines.map((m) => (
              <span key={m} className="inline-flex h-[22px] items-center border border-border px-2 text-[12px] capitalize text-ink2">
                {m}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
export default async function ArtistsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const country = params.country as CountryEnum | undefined;
  const career_stage = params.stage as CareerStageEnum | undefined;
  const discipline = params.discipline as DisciplineEnum | undefined;
  const openForCommissions = params.commissions === "1";

  const today = new Date().toISOString().split("T")[0];
  // Viewer profile chains off auth so it overlaps the directory queries.
  const [artists, { collectedIds, worksCounts, worksPreviews, spotlightProfileId }, viewerProfile] =
    await Promise.all([
      getProfiles({ country, career_stage, discipline, openForCommissions }),
      getCachedDirectoryData(today),
      getServerUser().then(({ user }) => (user ? getProfileById(user.id) : null)),
    ]);
  const isAdmin = viewerProfile?.role === "admin" || viewerProfile?.role === "owner";

  const collectedSet = new Set(collectedIds);
  const hasFilters = !!(country || career_stage || discipline || openForCommissions);
  const spotlightArtist =
    !hasFilters && spotlightProfileId ? (artists.find((a) => a.id === spotlightProfileId) ?? null) : null;
  const rest = spotlightArtist ? artists.filter((a) => a.id !== spotlightArtist.id) : artists;

  const worksFor = (a: ProfileWithImage) => {
    const w = worksPreviews[a.id] ?? [];
    return w.length >= 3 ? w : null;
  };
  // Untagged (null country) stays domestic — most bare signups never set one.
  const isInternational = (a: ProfileWithImage) => !!a.country && a.country !== "NZ" && a.country !== "AUS";

  // Tiers: work cards for anyone presentable with three works (domestic
  // first), then presentable rows, then international, then bare signups as
  // handles — never fake directory entries.
  const presentable = rest.filter(isPresentable).sort(byCompleteness);
  const withWorks = [
    ...presentable.filter((a) => !isInternational(a) && worksFor(a)),
    ...presentable.filter((a) => isInternational(a) && worksFor(a)),
  ];
  const moreDomestic = presentable.filter((a) => !isInternational(a) && !worksFor(a));
  const moreInternational = presentable.filter((a) => isInternational(a) && !worksFor(a));
  const unpresentable = rest.filter((a) => !isPresentable(a));
  const recentlyJoined = unpresentable.filter((a) => !isInternational(a));
  const internationalHandles = unpresentable.filter(isInternational);

  const badgesFor = (a: ProfileWithImage) =>
    computeBadges(
      { ...a, received_grants: (a as { received_grants?: string[] }).received_grants ?? [] },
      worksCounts[a.id] ?? 0,
      collectedSet.has(a.id)
    );

  const activeFilters = [
    country,
    career_stage,
    discipline ? `Discipline: ${DISCIPLINE_OPTIONS.find((d) => d.value === discipline)?.label ?? discipline}` : null,
  ].filter(Boolean);

  // Admin-only spotlight control, kept outside the card's link.
  const spotlightMenu = (a: ProfileWithImage) =>
    isAdmin ? (
      <AdminSpotlightMenu
        profileId={a.id}
        artistName={a.full_name ?? a.username}
        isSpotlit={a.id === spotlightProfileId}
      />
    ) : null;

  const rows = (list: ProfileWithImage[]) => (
    <div className="border-t border-border">
      {list.map((a) => (
        <div key={a.id} className="flex items-stretch">
          <div className="min-w-0 flex-1">
            <ArtistCard artist={a} view="list" badges={badgesFor(a)} />
          </div>
          {isAdmin && (
            <div className="flex items-center border-b border-border pr-1.5">{spotlightMenu(a)}</div>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div>
      {/* ══ Header — title, count, filters ══ */}
      <div>
        <div className="mx-auto max-w-[1600px] px-4 pt-8 sm:px-6 sm:pt-10 lg:px-12">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="text-[40px] leading-[1.05] tracking-[-0.03em] sm:text-[56px]">Artists</h1>
            <span className="text-[15px] text-[color:var(--fg-subtle)]">{artists.length}</span>
            {activeFilters.length > 0 && (
              <span className="text-[13px] text-ink3">{activeFilters.join(" · ")}</span>
            )}
          </div>
          <p className="mb-5 mt-3 text-[15px] text-ink2">Artists working across Aotearoa and Australia, in every discipline.</p>
          <Suspense>
            <ArtistFilters />
          </Suspense>
        </div>
      </div>

      {/* ══ Content — white cards on the feed surface ══ */}
      <div className="min-h-screen">
        <div className="mx-auto max-w-[1600px] space-y-14 px-4 py-6 sm:px-6 lg:px-12">
          {spotlightArtist && (
            <div className="relative">
              <ArtistSpotlightHero artist={spotlightArtist} works={worksPreviews[spotlightArtist.id] ?? []} />
              {isAdmin && <div className="absolute right-2 top-2 z-10">{spotlightMenu(spotlightArtist)}</div>}
            </div>
          )}

          {rest.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">No artists match those filters.</p>
          )}

          {withWorks.length > 0 && (
            <section className="space-y-3">
              <p className="t-section-label">Directory</p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4 sm:gap-4">
                {withWorks.map((a) => (
                  <div key={a.id} className="relative">
                    <WorkCard artist={a} works={worksFor(a)!} />
                    {isAdmin && <div className="absolute right-1.5 top-1.5 z-10 bg-white">{spotlightMenu(a)}</div>}
                  </div>
                ))}
              </div>
              {!viewerProfile && <ArtistDirectorySignupTrigger />}
            </section>
          )}

          {moreDomestic.length > 0 && (
            <section className="space-y-3">
              <p className="t-section-label">More artists</p>
              {rows(moreDomestic)}
            </section>
          )}

          {(moreInternational.length > 0 || internationalHandles.length > 0) && (
            <section className="space-y-3">
              <p className="t-section-label">International</p>
              {moreInternational.length > 0 && rows(moreInternational)}
              {internationalHandles.length > 0 && <HandleChips artists={internationalHandles} />}
            </section>
          )}

          {recentlyJoined.length > 0 && (
            <section className="space-y-3">
              <p className="t-section-label">Recently joined</p>
              <HandleChips artists={recentlyJoined} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
