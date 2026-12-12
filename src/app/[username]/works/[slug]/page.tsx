import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfile } from "@/lib/profiles";
import { formatPrice } from "@/lib/format-price";
import { WorkDetailViewer } from "@/components/profile/WorkDetailViewer";
import { AvailableWorkPill } from "@/components/profile/AvailableWorkPill";
import { WorkEngagementTracker } from "@/components/profile/WorkEngagementTracker";
import { ProjectThread } from "@/components/works/ProjectThread";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import { SaveToBoard } from "@/components/boards/SaveToBoard";
import type { WorkImage } from "@/types/database";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

interface Props {
  params: Promise<{ username: string; slug: string }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type WorkRow = {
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

const WORK_SELECT = "id, url, caption, description, title, year, medium, dimensions, hide_from_archive, content_type, audio_url, video_url, text_content, embed_url, embed_provider, price_cents, is_poa, price_currency, is_available, hide_available, hide_price, current_owner_id, creator_id, listing_mode, acquisition_mode, ledger_id, slug";

// React.cache — generateMetadata and the page both call this; without the
// cache every query in here ran TWICE per request.
const getWorkData = cache(async function getWorkData(username: string, slug: string) {
  // Profile and (request-deduped) auth resolve in one wave.
  const [profile, { supabase, user }] = await Promise.all([
    getProfile(username),
    getServerUser(),
  ]);
  if (!profile) return null;

  const isUUID = UUID_RE.test(slug);

  let work: WorkRow | null = null;

  if (!isUUID) {
    const { data } = await supabase.from("artworks").select(WORK_SELECT)
      .eq("slug", slug).eq("profile_id", profile.id).maybeSingle();
    work = data;
  }
  if (!work && isUUID) {
    const { data } = await supabase.from("artworks").select(WORK_SELECT)
      .eq("id", slug).eq("profile_id", profile.id).maybeSingle();
    work = data;
  }

  if (!work) return null;

  // All five lookups depend only on work.id — one wave, not two.
  const [galleryResult, editionsResult, projectResult, selectedEntryResult] = await Promise.all([
    supabase.from("work_images").select("*").eq("artwork_id", work.id).order("position", { ascending: true }),
    supabase.from("editions").select("id, label, type, price_cents, currency, poa, listing_mode, listed, dimensions, sort_order").eq("work_id", work.id).eq("listed", true).order("sort_order", { ascending: true }),
    supabase
      .from("projects")
      .select("id, title, description, opportunity_id, opportunity:opportunity_id(title, organiser, type)")
      .eq("artwork_id", work.id)
      .maybeSingle(),
    supabase
      .from("artwork_provenance_ledger")
      .select("entry_type")
      .eq("artwork_id", work.id)
      .eq("entry_type", "selected")
      .maybeSingle(),
  ]);

  const project = projectResult.data ?? null;
  const selectedEntry = selectedEntryResult.data ?? null;

  const [updatesResult, campaignResult] = await Promise.all([
    project
      ? supabase
          .from("project_updates")
          .select("id, title, caption, update_tag, image_url, created_at")
          .eq("project_id", (project as { id: string }).id)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase
      .from("campaigns")
      .select("id, title, campaign_type, slug, landing_page_slug, status, updated_at")
      .eq("hero_work_id", work.id)
      .eq("status", "live")
      .maybeSingle(),
  ]);

  const updates = updatesResult.data ?? [];
  const linkedCampaign = campaignResult.data ?? null;

  const editions = (editionsResult.data ?? []).map(e => ({
    id: e.id,
    label: e.label,
    type: e.type,
    price_cents: e.price_cents ?? null,
    currency: (e.currency ?? "NZD") as string,
    poa: e.poa ?? false,
    listing_mode: e.listing_mode ?? "enquire",
    listed: e.listed ?? false,
    dimensions: e.dimensions ?? null,
    sort_order: e.sort_order ?? 0,
  }));

  return {
    profile,
    work,
    galleryImages: (galleryResult.data ?? []) as WorkImage[],
    editions,
    project,
    updates,
    selectedEntry,
    linkedCampaign,
    viewer: user,
  };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username, slug } = await params;
  const result = await getWorkData(username, slug);
  if (!result) return { title: "Work not found" };
  const { profile, work } = result;
  const artistName = profile.full_name ?? profile.username;
  const title = work.title ?? work.caption ?? "Untitled";
  // Under 18: opens from its link, but stays out of search and link previews.
  if (profile.is_minor) {
    return { title: `${title}, ${artistName}`, robots: { index: false, follow: false } };
  }
  return {
    title: `${title}, ${artistName}`,
    description: work.description ? work.description.slice(0, 155) : `${title} by ${artistName}.`,
    // One URL per work: the UUID form and the slug form both resolve.
    alternates: { canonical: `/${username}/works/${work.slug ?? work.id}` },
    openGraph: { images: work.url ? [{ url: work.url }] : [] },
  };
}

export default async function WorkDetailPage({ params }: Props) {
  const { username, slug } = await params;
  const result = await getWorkData(username, slug);
  if (!result) notFound();

  const { profile, work, galleryImages, editions, project, updates, selectedEntry, linkedCampaign, viewer } = result;
  const isOwner = viewer?.id === profile.id;

  if (work.hide_from_archive && !isOwner) notFound();

  // Old links and share cards still use the id form. Send them to the slug URL
  // so Google keeps one URL per work instead of reporting the id form as a
  // duplicate.
  if (work.slug && UUID_RE.test(slug)) permanentRedirect(`/${username}/works/${work.slug}`);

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
      <div className="flex items-center gap-3 text-[13px] text-[color:var(--ink3)]">
        <Link href={`/${username}?tab=work`} className="hover:text-foreground transition-colors">
          ← {artistName}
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
              {isSold && !isOwner && <p className="t-section-label">Sold</p>}
            </div>
          )}
          {!isAvailable && !isOwner && !profile.is_minor && (
            <div className="mt-4">
              <SaveToBoard itemType="artwork" itemId={work.id} isAuthenticated={!!viewer} className="ui-sq" />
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
            <div className="mt-[22px] flex items-center justify-between border-t border-border pt-3 text-[13px] text-[color:var(--ink3)]">
              <span>{work.ledger_id}</span>
              <Link href={`/provenance/${work.ledger_id}`} className="border-b border-[color:var(--fg-subtle)] text-foreground hover:border-foreground">
                Recorded on Patronage
              </Link>
            </div>
          )}
        </aside>
      </div>

      {/* ── Project Thread — full-width below the main grid ── */}
      {project && updates.length >= 0 && (
        <section className="mt-14 border-t border-foreground pt-5">
          <p className="t-section-label mb-4 !text-foreground">The life of this work</p>
          <ProjectThread
            project={{
              title: (project as unknown as { title: string }).title,
              opportunity_id: (project as unknown as { opportunity_id: string | null }).opportunity_id,
              opportunity: (project as unknown as { opportunity?: { title: string; organiser?: string | null; type: string } | null }).opportunity ?? null,
            }}
            updates={(updates as Array<{
              id: string;
              title: string | null;
              caption: string | null;
              update_tag: string;
              image_url: string | null;
              created_at: string;
            }>).map(u => ({
              ...u,
              update_tag: (u.update_tag ?? "update") as "concept" | "update" | "milestone" | "complete",
            }))}
            campaignOutcome={linkedCampaign ? {
              title: (linkedCampaign as unknown as { title: string }).title,
              campaignType: (linkedCampaign as unknown as { campaign_type: string }).campaign_type,
              slug: (linkedCampaign as unknown as { slug: string; landing_page_slug: string | null }).landing_page_slug ?? (linkedCampaign as unknown as { slug: string }).slug,
              artistUsername: profile.username,
              liveDate: (linkedCampaign as unknown as { updated_at: string }).updated_at,
            } : null}
          />
        </section>
      )}
    </div>
  );
}