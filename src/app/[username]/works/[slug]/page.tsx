import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfile, getProfileById } from "@/lib/profiles";
import { getThread } from "@/lib/projects";
import { WorkDetailView, type WorkRow } from "@/components/works/WorkDetailView";
import { ThanksLanding } from "@/components/thanks/ThanksLanding";
import { getThanksByToken } from "@/lib/thanks";
import type { WorkImage } from "@/types/database";

interface Props {
  params: Promise<{ username: string; slug: string }>;
  searchParams?: Promise<{ from?: string; thanks?: string }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  // A transferred work names its collection only when opted in (owner_public,
  // migration 237). Read on its own so the page still works without the column.
  const transferred = !work.is_available && !!work.current_owner_id && work.current_owner_id !== work.creator_id;
  const collectionPromise = transferred
    ? (async () => {
        const { data: flag, error } = await supabase.from("artworks").select("owner_public").eq("id", work.id).maybeSingle();
        if (error || !(flag as { owner_public?: boolean } | null)?.owner_public) return null;
        const { data: owner } = await supabase.from("profiles").select("username, full_name").eq("id", work.current_owner_id!).maybeSingle();
        return owner?.username ? { username: owner.username as string, name: (owner.full_name ?? owner.username) as string } : null;
      })().catch(() => null)
    : Promise.resolve(null);

  // The thread as Explore shows it, plus who's looking (for notes and appreciation).
  const [threadData, viewerProfile, campaignResult, collection] = await Promise.all([
    project ? getThread((project as { id: string }).id) : Promise.resolve(null),
    user ? getProfileById(user.id) : Promise.resolve(null),
    supabase
      .from("campaigns")
      .select("id, title, campaign_type, slug, landing_page_slug, status, updated_at")
      .eq("hero_work_id", work.id)
      .eq("status", "live")
      .maybeSingle(),
    collectionPromise,
  ]);

  const posts = threadData?.posts ?? [];
  const { data: mine } = user && user.id !== profile.id && posts.length > 0
    ? await supabase.from("update_appreciations").select("update_id").eq("user_id", user.id).in("update_id", posts.map((p) => p.id))
    : { data: [] as { update_id: string }[] };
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
    thread: { posts, appreciatedIds: (mine ?? []).map((r) => r.update_id as string) },
    selectedEntry,
    linkedCampaign,
    collection,
    viewer: user
      ? {
          id: user.id,
          name: viewerProfile?.full_name ?? viewerProfile?.username,
          username: viewerProfile?.username,
          avatarUrl: viewerProfile?.avatar_url ?? null,
        }
      : null,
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

export default async function WorkDetailPage({ params, searchParams }: Props) {
  const { username, slug } = await params;
  const { from, thanks: thanksToken } = (await searchParams) ?? {};
  const result = await getWorkData(username, slug);
  if (!result) notFound();

  const { profile, work, viewer } = result;
  const isOwner = viewer?.id === profile.id;

  if (work.hide_from_archive && !isOwner) notFound();

  // Old links and share cards still use the id form. Send them to the slug URL
  // so Google keeps one URL per work instead of reporting the id form as a
  // duplicate.
  if (work.slug && UUID_RE.test(slug)) permanentRedirect(`/${username}/works/${work.slug}${thanksToken ? `?thanks=${encodeURIComponent(thanksToken)}` : ""}`);

  // Arrived from an emailed thanks: show it, highlighted, with Accept / Maybe next time.
  const thanks = thanksToken && !isOwner ? await getThanksByToken(thanksToken) : null;
  const thanksFits = thanks && thanks.artwork_id === work.id && (thanks.is_open || thanks.is_mine) ? thanks : null;

  // Opened from the collector's page: the way back is to them, not the artist.
  const c = result.collection;
  const backTo = c && from === c.username ? { href: `/${c.username}`, label: c.name } : null;

  return (
    <WorkDetailView
      username={username}
      data={result}
      backTo={backTo}
      thanksHighlightId={thanksFits?.id ?? null}
      thanksLanding={
        thanksFits ? (
          <ThanksLanding
            token={thanksToken!}
            artistName={profile.full_name ?? profile.username}
            workTitle={work.title?.trim() || work.caption?.trim() || "this work"}
            message={thanksFits.message}
            recipientName={thanksFits.recipient_name}
            anonymous={thanksFits.is_anonymous}
            kind={thanksFits.kind}
            signedIn={!!viewer}
            isMine={thanksFits.is_mine}
            returnPath={`/${username}/works/${work.slug ?? work.id}?thanks=${thanksToken}`}
          />
        ) : null
      }
    />
  );
}
