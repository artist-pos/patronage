import Link from "next/link";
import type { ProfileWithImage } from "@/types/database";
import type { WorkPreview } from "./ArtistCard";

interface Props {
  artist: ProfileWithImage;
  /** Up to four recent works, shown as a quiet strip under the bio. */
  works?: WorkPreview[];
}

/**
 * Spotlight (R11 Artists board): the work large on the left in a warm well,
 * shown whole; name, practice and bio on the right, a strip of recent works
 * that come to full colour on hover, and the way into the profile.
 */
export function ArtistSpotlightHero({ artist, works = [] }: Props) {
  const displayName = artist.full_name ?? artist.username;
  const location = [artist.city, artist.country].filter(Boolean).join(", ");
  const meta = [(artist.medium ?? [])[0], artist.career_stage, location].filter(Boolean).join(" · ");
  const href = `/${artist.username}`;
  const img = artist.primary_image_url ?? artist.avatar_url;
  const recent = works.slice(0, 4);

  return (
    <section className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12">
      <Link href={href} className="relative block aspect-[4/3] bg-[#F0EFEC] lg:aspect-auto lg:min-h-[420px]">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={displayName} className="absolute inset-0 h-full w-full object-contain p-6 sm:p-9" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-5xl text-[color:var(--fg-subtle)]">
            {displayName.charAt(0).toUpperCase()}
          </span>
        )}
      </Link>

      <div className="flex min-w-0 flex-col">
        <p className="t-section-label">Spotlight</p>
        <h2 className="mt-3 text-[34px] leading-[1.05] tracking-[-0.03em] sm:text-[48px]">
          <Link href={href} className="hover:underline hover:decoration-[color:var(--border-mid)] hover:underline-offset-[6px]">
            {displayName}
          </Link>
        </h2>
        {meta && <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.08em] text-ink3">{meta}</p>}

        {artist.bio && <p className="mt-5 line-clamp-5 text-[17px] leading-[1.6] text-ink2">{artist.bio}</p>}

        {recent.length > 0 && (
          <div className="mt-6">
            <p className="t-section-label mb-2">Recent work</p>
            <div className="grid grid-cols-4 gap-1.5">
              {recent.map((w, i) => (
                <Link key={i} href={href} className="relative block aspect-square bg-[#F0EFEC]" title={w.title ?? undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={w.src}
                    alt={w.title ?? `Work by ${displayName}`}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-contain grayscale transition-[filter] duration-200 hover:grayscale-0"
                  />
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-4 pt-6">
          <Link
            href={href}
            className="inline-flex h-9 items-center border border-border-mid bg-white px-3.5 text-[14px] text-ink2 transition-colors hover:border-foreground hover:text-foreground"
          >
            View profile
          </Link>
          {artist.open_for_commissions && (
            <span className="flex items-center gap-1.5 text-[13px] text-brand">
              <span className="h-1.5 w-1.5 bg-brand" />
              Open for commissions
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
