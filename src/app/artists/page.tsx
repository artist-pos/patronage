import { Suspense } from "react";
import Link from "next/link";
import { getProfiles, getProfileById } from "@/lib/profiles";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getCachedDirectoryData } from "@/lib/artists-directory";
import { byCompleteness, artistCompleteness } from "@/lib/artist-completeness";
import type { WorkPreview } from "@/components/artists/ArtistCard";
import { ArtistFilters } from "@/components/artists/ArtistFilters";
import { WorkStrip } from "@/components/artists/WorkStrip";
import { ArtistSpotlightHero } from "@/components/artists/ArtistSpotlightHero";
import { AdminSpotlightMenu } from "@/components/artists/AdminSpotlightMenu";
import { computeBadges, type BadgeSet } from "@/lib/badges";
import { DISCIPLINE_OPTIONS } from "@/lib/disciplines";
import { getAvatarGradient } from "@/lib/defaults";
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

const placeOf = (a: ProfileWithImage) => [a.city, a.country].filter(Boolean).join(", ");

/** First sentence of the bio, the artist's own line. */
const lineOf = (a: ProfileWithImage) => a.bio?.trim().split(/(?<=[.!?])\s/)[0] ?? null;

function Badges({ badges }: { badges: BadgeSet }) {
  const pills = [
    badges.verified && (["Verified", "badge-verified"] as const),
    badges.exhibited && (["Exhibited", "badge-exhibited"] as const),
    badges.grantRecipient && (["Grant", "badge-grant"] as const),
    badges.collected && (["Collected", "badge-exhibited"] as const),
  ].filter(Boolean) as (readonly [string, string])[];
  if (pills.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {pills.map(([label, cls]) => (
        <span key={label} className={`badge ${cls}`}>
          {label}
        </span>
      ))}
    </div>
  );
}

// Directory card (04 Artists Directory board): square portrait, name and
// commission status, place and disciplines, the artist's own line, then three
// recent works, muted until hovered. Plain <img>: variable-ratio artwork.
function DirectoryCard({ artist, works, badges, menu }: { artist: ProfileWithImage; works: WorkPreview[]; badges: BadgeSet; menu: React.ReactNode }) {
  const name = artist.full_name ?? artist.username;
  const href = `/${artist.username}`;
  const portrait = artist.avatar_url ?? artist.primary_image_url;
  const meta = [placeOf(artist), (artist.medium ?? []).slice(0, 2).join(", ")].filter(Boolean).join(" · ");
  const line = lineOf(artist);
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-4 border-t border-border py-5">
      <Link href={href} aria-label={`${name}, profile`} className="relative block h-24 w-24 overflow-hidden bg-[#F0EFEC]">
        {portrait ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={portrait} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${getAvatarGradient(artist.username).from}, ${getAvatarGradient(artist.username).to})` }} />
        )}
      </Link>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 flex-wrap items-center gap-x-3">
            <Link href={href} className="text-[15px] font-medium hover:underline hover:underline-offset-4">
              {name}
            </Link>
            {artist.open_for_commissions && (
              <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-brand">
                <span className="h-1.5 w-1.5 bg-brand" />
                Open for commissions
              </span>
            )}
          </p>
          {menu}
        </div>
        {meta && <p className="text-[13px] text-ink3">{meta}</p>}
        {line && <p className="mt-1 line-clamp-2 text-[15px] leading-[23px] text-ink2">{line}</p>}
        <Badges badges={badges} />
        <WorkStrip
          fallbackLabel={`Work by ${name}`}
          works={works.slice(0, 3).map((w) => ({
            href: w.id ? `/${artist.username}/works/${w.slug ?? w.id}` : href,
            src: w.src,
            title: w.title,
            ratio: w.ratio,
          }))}
        />
      </div>
    </div>
  );
}

// Profiles not yet filled in: names only, folded away until asked for.
function Folded({ title, artists }: { title: string; artists: ProfileWithImage[] }) {
  if (artists.length === 0) return null;
  return (
    <details className="group border-t border-border">
      <summary className="flex h-12 cursor-pointer list-none items-center justify-between gap-4 text-[15px] [&::-webkit-details-marker]:hidden">
        <span>
          {title} <span className="text-ink3">{artists.length}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden className="text-ink3 transition-transform group-open:rotate-180">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <ul className="grid grid-cols-1 gap-x-10 pb-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {artists.map((a) => {
          const place = placeOf(a);
          return (
            <li key={a.id} className="border-t border-border">
              <Link href={`/${a.username}`} className="flex min-h-10 items-baseline justify-between gap-3 py-2 text-[14px] hover:underline hover:underline-offset-4">
                <span className="truncate">{a.full_name ?? `@${a.username}`}</span>
                {place && <span className="shrink-0 truncate text-[13px] text-ink3">{place}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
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

  const worksFor = (a: ProfileWithImage) => worksPreviews[a.id] ?? [];
  // Untagged (null country) stays domestic — most bare signups never set one.
  const isInternational = (a: ProfileWithImage) => !!a.country && a.country !== "NZ" && a.country !== "AUS";
  // A card has to say something about the artist: a name, a picture, and
  // either their own words or their work.
  const isComplete = (a: ProfileWithImage) => {
    const c = artistCompleteness(a);
    return c.hasName && c.hasImage && (c.hasBio || worksFor(a).length > 0);
  };
  // Cards: those with work first, then the rest by completeness.
  const byWorkThenCompleteness = (a: ProfileWithImage, b: ProfileWithImage) =>
    Math.min(worksFor(b).length, 3) - Math.min(worksFor(a).length, 3) || byCompleteness(a, b);

  const complete = rest.filter(isComplete).sort(byWorkThenCompleteness);
  const cards = complete.filter((a) => !isInternational(a));
  const international = [...complete.filter(isInternational), ...rest.filter((a) => !isComplete(a) && isInternational(a)).sort(byCompleteness)];
  const incomplete = rest.filter((a) => !isComplete(a) && !isInternational(a)).sort(byCompleteness);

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

  // Admin-only spotlight control, kept outside the card's links.
  const spotlightMenu = (a: ProfileWithImage) =>
    isAdmin ? (
      <AdminSpotlightMenu profileId={a.id} artistName={a.full_name ?? a.username} isSpotlit={a.id === spotlightProfileId} />
    ) : null;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-20 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      {/* ══ Header ══ */}
      <div className="max-w-[720px]">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-[32px] font-medium leading-[38px] tracking-[-0.01em]">Artists</h1>
          {activeFilters.length > 0 && <span className="text-[13px] text-ink3">{activeFilters.join(" · ")}</span>}
        </div>
        <p className="mt-3 text-[15px] text-ink2">
          Artists working across Aotearoa and Australia, in every discipline. See{" "}
          <Link href="/feed" className="underline underline-offset-2">
            what they are making this week
          </Link>
          , or find{" "}
          <Link href="/works" className="underline underline-offset-2">
            work available to acquire
          </Link>
          .
        </p>
      </div>

      <div className="mt-7">
        <Suspense>
          <ArtistFilters />
        </Suspense>
      </div>

      {spotlightArtist && (
        <div className="relative mb-6 mt-2">
          <ArtistSpotlightHero artist={spotlightArtist} works={worksPreviews[spotlightArtist.id] ?? []} />
          {isAdmin && <div className="absolute right-2 top-2 z-10">{spotlightMenu(spotlightArtist)}</div>}
        </div>
      )}

      {rest.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">No artists match those filters.</p>}

      {cards.length > 0 && (
        <div className="grid grid-cols-1 gap-x-10 md:gap-x-16 md:grid-cols-[repeat(auto-fill,minmax(400px,1fr))]">
          {cards.map((a) => (
            <DirectoryCard key={a.id} artist={a} works={worksFor(a)} badges={badgesFor(a)} menu={spotlightMenu(a)} />
          ))}
        </div>
      )}

      {!viewerProfile && cards.length > 0 && <ArtistDirectorySignupTrigger />}

      {(international.length > 0 || incomplete.length > 0) && (
        <div className="mt-12 border-b border-border">
          <Folded title="International" artists={international} />
          <Folded title="Profiles in progress" artists={incomplete} />
        </div>
      )}
    </div>
  );
}
