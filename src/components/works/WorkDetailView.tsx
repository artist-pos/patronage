import Link from "next/link";
import { formatPrice } from "@/lib/format-price";
import { WorkDetailViewer } from "@/components/profile/WorkDetailViewer";
import { AvailableWorkPill } from "@/components/profile/AvailableWorkPill";
import { WorkEngagementTracker } from "@/components/profile/WorkEngagementTracker";
import { ProjectThread } from "@/components/works/ProjectThread";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import { SaveToBoard } from "@/components/boards/SaveToBoard";
import { ThreadTimeline, type ThreadViewer } from "@/components/projects/ThreadTimeline";
import type { ThreadPost } from "@/lib/projects";
import { ThanksBlock } from "@/components/thanks/ThanksBlock";
import type { Profile, WorkImage } from "@/types/database";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

export type WorkRow = {
  id: string; url: string | null; caption: string | null; description: string | null;
  title: string | null; year: number | null; medium: string | null;
  dimensions: string | null; hide_from_archive: boolean; content_type: string;
  audio_url: string | null; video_url: string | null;
  text_content: string | null; embed_url: string | null; embed_provider: string | null;
  price_cents: number | null; is_poa: boolean | null; price_currency: string | null;
  is_available: boolean; hide_available: boolean | null; hide_price: boolean | null;
  current_owner_id: string | null; creator_id: string; listing_mode: string | null;
  acquisition_mode: string | null; ledger_id: string | null; slug: string | null;
};

export interface WorkDetailData {
  profile: Profile & { city?: string | null };
  work: WorkRow;
  galleryImages: WorkImage[];
  editions: { id: string; label: string; type: string; price_cents: number | null; currency: string; poa: boolean; listing_mode: string; listed: boolean; dimensions: string | null; sort_order: number }[];
  project: object | null;
  /** The project's posts as Explore shows them, and which the viewer has appreciated. */
  thread: { posts: ThreadPost[]; appreciatedIds: string[] };
  selectedEntry: object | null;
  linkedCampaign: object | null;
  collection: { username: string; name: string } | null;
  viewer: ThreadViewer | null;
}

/** The work page itself: media, details, collection, record and the life of the work. */
export function WorkDetailView({ username, data, backTo, thanksLanding, thanksHighlightId }: {
  username: string;
  data: WorkDetailData;
  /** The banner for someone who followed an emailed thanks. */
  thanksLanding?: React.ReactNode;
  thanksHighlightId?: string | null;
  /** Arrived from somewhere other than the artist's page (a collection): go back there. */
  backTo?: { href: string; label: string } | null;
}) {
  const { profile, work, galleryImages, editions, project, thread, selectedEntry, linkedCampaign, collection, viewer } = data;
  const campaign = linkedCampaign as { title: string; slug: string; landing_page_slug: string | null } | null;
  const isOwner = viewer?.id === profile.id;
  const artistName = profile.full_name ?? profile.username;
  const displayTitle = work.title ?? work.caption ?? "Untitled";

  const isAvailable = work.is_available && !work.hide_available;
  const isSold =
    !work.is_available &&
    !!work.current_owner_id && work.current_owner_id !== work.creator_id;

  const artistPlace = [profile.city, profile.country === "NZ" ? "New Zealand" : profile.country === "AUS" ? "Australia" : profile.country === "Global" ? null : profile.country].filter(Boolean).join(", ") || null;
  const priceLabel = work.hide_price ? null : formatPrice(work.price_cents, work.price_currency ?? "NZD", !!work.is_poa);

  const metaLine = [
    work.year ? String(work.year) : null,
    work.medium,
    work.dimensions,
  ].filter(Boolean).join(" · ");

  // ── Structured data for image-based works.
  // Google's Product rich results require a priced offer (or reviews/ratings);
  // a Product without one is reported as a critical issue in Search Console.
  // So only a work on sale with a visible price is a Product. Every other work
  // (archive, sold, price on application) is described as a VisualArtwork,
  // which has no such requirement.
  const workUrl = `${SITE_URL}/${username}/works/${work.slug ?? work.id}`;
  const priced = isAvailable && !work.is_poa && !work.hide_price && work.price_cents != null;
  const productSchema =
    work.content_type === "image" || !work.content_type
      ? priced
        ? {
            "@context": "https://schema.org",
            "@type": "Product",
            name: displayTitle,
            ...(work.description || metaLine
              ? { description: work.description ?? metaLine }
              : {}),
            ...(work.url ? { image: work.url } : {}),
            brand: { "@type": "Person", name: artistName },
            url: workUrl,
            offers: {
              "@type": "Offer",
              availability: "https://schema.org/InStock",
              url: workUrl,
              price: String((work.price_cents as number) / 100),
              priceCurrency: work.price_currency ?? "NZD",
            },
          }
        : {
            "@context": "https://schema.org",
            "@type": "VisualArtwork",
            name: displayTitle,
            ...(work.description || metaLine
              ? { description: work.description ?? metaLine }
              : {}),
            ...(work.url ? { image: work.url } : {}),
            creator: { "@type": "Person", name: artistName, url: `${SITE_URL}/${username}` },
            ...(work.medium ? { artMedium: work.medium } : {}),
            ...(work.year ? { dateCreated: String(work.year) } : {}),
            url: workUrl,
          }
      : null;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-16 pt-5 sm:px-6 lg:px-12">
      {productSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
        />
      )}
      {!isOwner && <WorkEngagementTracker workId={work.id} />}
      {thanksLanding}
      <div className="flex items-center gap-3 text-[13px] text-[color:var(--ink3)]">
        <Link href={backTo?.href ?? `/${username}?tab=work`} className="hover:text-foreground transition-colors">
          ← {backTo?.label ?? artistName}
        </Link>
        {isOwner && (
          <>
            <span className="text-border">·</span>
            <Link href="/studio" className="hover:text-foreground transition-colors">Studio</Link>
          </>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-1 items-start gap-10 md:grid-cols-[minmax(0,1fr)_380px] lg:gap-14">
        {/* Left — media viewer */}
        {work.content_type === "audio" && work.audio_url && (
          <div className="bg-stone-900 text-white flex flex-col items-center justify-center gap-6 p-10 min-h-[320px]">
            {work.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={work.url} alt="" className="w-32 h-32 object-cover rounded" />
            )}
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <audio controls src={work.audio_url} className="w-full max-w-md" />
          </div>
        )}
        {work.content_type === "video" && work.video_url && (
          <div className="bg-black flex items-center justify-center min-h-[320px]">
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video controls src={work.video_url} className="w-full max-h-[600px]" />
          </div>
        )}
        {(work.content_type === "video" || work.content_type === "embed") && !work.video_url && work.embed_url && (
          <div className="aspect-video bg-black">
            <iframe
              src={work.embed_url}
              className="w-full h-full"
              allow="autoplay; fullscreen; picture-in-picture"
              frameBorder="0"
              title={displayTitle}
            />
          </div>
        )}
        {work.content_type === "text" && work.text_content && (
          <div className="bg-stone-50 p-8 min-h-[320px] overflow-y-auto max-h-[700px]">
            <pre className="text-sm text-stone-800 leading-relaxed whitespace-pre-wrap">
              {work.text_content}
            </pre>
          </div>
        )}
        {(work.content_type === "image" || (!work.content_type) || (work.content_type === "audio" && !work.audio_url)) && (
          <WorkDetailViewer primaryUrl={work.url ?? ""} galleryImages={galleryImages} caption={displayTitle} />
        )}

        <aside className="md:sticky md:top-[84px]">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-[28px] font-normal leading-[34px] tracking-[-0.02em] sm:text-[32px] sm:leading-[38px]">{displayTitle}</h1>
            <span className="flex shrink-0 items-center gap-2 pt-1">
              <ShareTrigger
                variant="icon"
                className="ui-sq"
                payload={{
                  type: "work",
                  title: displayTitle,
                  sub: work.caption ?? work.medium ?? "",
                  price: null,
                  tag: work.medium ?? "",
                  handle: username,
                  imageUrl: work.url,
                  shareUrl: `${SITE_URL}/${username}/works/${work.slug ?? work.id}`,
                }}
              />
              {/* For sale, Save sits beside Buy now instead. */}
              {!isAvailable && !isOwner && !profile.is_minor && (
                <SaveToBoard itemType="artwork" itemId={work.id} isAuthenticated={!!viewer} className="ui-sq" />
              )}
            </span>
          </div>
          {metaLine && <p className="mt-2 text-[13px] text-[color:var(--ink3)]">{metaLine}</p>}

          <Link href={`/${username}`} className="mt-[18px] flex items-center gap-2.5">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={profile.avatar_url} alt="" className="h-8 w-8 object-cover" />
            ) : (
              <span className="block h-8 w-8 bg-[color:var(--hover)]" />
            )}
            <span>
              <span className="block text-[14px] leading-[18px] hover:underline">{artistName}</span>
              {artistPlace && <span className="text-[13px] text-[color:var(--ink3)]">{artistPlace}</span>}
            </span>
          </Link>

          {(isAvailable || isSold) && (
            <div className="mt-[22px] border-t border-border pt-[18px]">
              {isAvailable && (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[28px] leading-8">{priceLabel ?? "Available"}</span>
                    <span className="text-[13px] text-[color:var(--ink3)]">{editions.length > 0 ? "Editions available" : "Original"}</span>
                  </div>
                  <div className="mt-3.5 flex items-center gap-2">
                    <AvailableWorkPill
                      artistId={profile.id}
                      artistName={artistName}
                      artworkId={work.id}
                      workTitle={work.title ?? work.caption}
                      workDescription={work.description}
                      priceCents={work.price_cents ?? null}
                      isPoa={work.is_poa ?? false}
                      priceCurrency={(work.price_currency as "NZD" | "AUD") ?? "NZD"}
                      hidePrice={work.hide_price ?? false}
                      listingMode={(work.listing_mode as "direct_sale" | "enquire_first") ?? "enquire_first"}
                      acquisitionMode={(work.acquisition_mode as "buy_now" | "make_offer" | "enquire_first") ?? "enquire_first"}
                      workImageUrl={work.url}
                      year={work.year}
                      medium={work.medium}
                      dimensions={work.dimensions}
                      metaLine={metaLine || null}
                      editions={editions}
                    />
                    {!isOwner && !profile.is_minor && (
                      <SaveToBoard itemType="artwork" itemId={work.id} isAuthenticated={!!viewer} className="ui-sq" />
                    )}
                  </div>
                  {!viewer && (
                    <p className="mt-2.5 text-[13px] text-[color:var(--ink3)]">
                      <Link href="/auth/login" className="underline underline-offset-[3px]">Sign in</Link> to enquire about this work.
                    </p>
                  )}
                </>
              )}
              {isSold && collection ? (
                <p className="text-[14px]">
                  <span className="text-[color:var(--ink3)]">In the collection of </span>
                  <Link href={`/${collection.username}`} className="underline underline-offset-[3px] hover:text-[color:var(--ink2)]">
                    {collection.name}
                  </Link>
                </p>
              ) : (
                isSold && !isOwner && <p className="t-section-label">Collected</p>
              )}
            </div>
          )}

          {selectedEntry && (() => {
            const opps = (selectedEntry as unknown as { opportunities?: { type?: string }[] | { type?: string } | null }).opportunities;
            const oppType = Array.isArray(opps) ? opps[0]?.type : opps?.type;
            return oppType ? <p className="mt-4"><span className="ui-pill">Selected · {oppType}</span></p> : null;
          })()}

          {work.description && (
            <p className="mt-[22px] whitespace-pre-wrap text-[15px] leading-6 text-[color:var(--ink2)]">{work.description}</p>
          )}

          {work.ledger_id && (
            <Link
              href={`/provenance/${work.ledger_id}`}
              className="group mt-6 inline-flex items-baseline gap-2 text-[12px] text-[color:var(--fg-subtle)] transition-colors hover:text-foreground"
            >
              <span>Recorded on Patronage</span>
              <span className="tracking-[0.04em] opacity-70 group-hover:opacity-100">{work.ledger_id}</span>
              <span aria-hidden>→</span>
            </Link>
          )}

          <ThanksBlock target={{ artworkId: work.id }} isOwner={isOwner} highlightId={thanksHighlightId} className="mt-8 border-t border-border pt-4" />
        </aside>
      </div>

      {/* ── Project Thread — full-width below the main grid ── */}
      {project && (
        <section className="mt-14 border-t border-foreground pt-5">
          <p className="t-section-label mb-4 !text-foreground">The life of this work</p>
          <ProjectThread
            title={(project as { title: string }).title}
            organiser={(project as { opportunity?: { organiser?: string | null } | null }).opportunity?.organiser ?? null}
            dates={thread.posts.map((p) => p.created_at)}
          >
            <ThreadTimeline
              posts={thread.posts}
              viewer={viewer ?? {}}
              isOwner={isOwner}
              appreciatedIds={new Set(thread.appreciatedIds)}
            />
            {campaign && (
              <p className="mt-2 pl-10 text-sm">
                <span className="text-[color:var(--ink3)]">Live: </span>
                <Link href={`/live/${campaign.landing_page_slug ?? campaign.slug}/${profile.username}`} className="underline underline-offset-[3px]">
                  {campaign.title}
                </Link>
              </p>
            )}
            {/* The thread's thanks close it, under the last post. */}
            <ThanksBlock
              target={{ projectId: (project as { id: string }).id }}
              isOwner={isOwner}
              highlightId={thanksHighlightId}
              inline
              className="mt-10 border-t border-border pl-10 pt-4"
            />
          </ProjectThread>
        </section>
      )}
    </div>
  );
}
