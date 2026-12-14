import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getThread, getArtistProjects } from "@/lib/projects";
import { getProfileById } from "@/lib/profiles";
import { ThreadScrollTo } from "@/components/projects/ThreadScrollTo";
import { ThreadHeader, threadSpan } from "@/components/projects/ThreadHeader";
import { ThreadTimeline } from "@/components/projects/ThreadTimeline";
import { CreateUpdateModal } from "@/components/feed/CreateUpdateModal";
import { ThanksLanding } from "@/components/thanks/ThanksLanding";
import { getThanksByToken } from "@/lib/thanks";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scroll?: string; thanks?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const thread = await getThread(id);
  if (!thread) return { title: "Project not found" };
  const name = thread.project.artist_full_name ?? thread.project.artist_username;
  const author = await getProfileById(thread.project.artist_id);
  if (author?.is_minor) return { title: `${thread.project.title} — ${name}`, robots: { index: false, follow: false } };
  return {
    title: `${thread.project.title} — ${name}`,
    description: thread.project.description ?? `Project thread by ${name} on Patronage.`,
    // Collapse ?scroll= variants to one canonical URL (the slug, param-less).
    alternates: { canonical: `/threads/${thread.project.slug ?? id}` },
  };
}

export default async function ThreadPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { scroll, thanks } = await searchParams;
  const thanksToken = thanks && /^[0-9a-f]{20,64}$/i.test(thanks) ? thanks : null;
  const thread = await getThread(id);
  if (!thread) notFound();

  // Redirect UUID access to slug URL, preserving ?scroll= so the target post stays visible
  if (UUID_RE.test(id) && thread.project.slug) {
    redirect(`/threads/${thread.project.slug}${scroll ? `?scroll=${scroll}` : thanksToken ? `?thanks=${thanksToken}` : ""}`);
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { project, posts } = thread;

  const [currentUserProfile, others] = await Promise.all([
    user ? getProfileById(user.id) : Promise.resolve(null),
    getArtistProjects(project.artist_id),
  ]);
  const isAdmin = currentUserProfile?.role === "admin" || currentUserProfile?.role === "owner";
  const isOwner = currentUserProfile?.id === project.artist_id;
  const artistName = project.artist_full_name ?? project.artist_username;
  const thanksInfo = thanksToken && !isOwner ? await getThanksByToken(thanksToken) : null;
  const thanksFits = thanksInfo && thanksInfo.project_id === project.id && (thanksInfo.is_open || thanksInfo.is_mine) ? thanksInfo : null;
  const firstName = artistName.split(" ")[0];

  const otherIds = others.filter((p) => p.id !== project.id).map((p) => p.id);
  const [{ data: myAppreciations }, { data: follow }, { data: otherPosts }] = await Promise.all([
    // The viewer's own appreciations on this thread's posts (225).
    user && !isOwner && posts.length > 0
      ? supabase.from("update_appreciations").select("update_id").eq("user_id", user.id).in("update_id", posts.map((p) => p.id))
      : Promise.resolve({ data: [] as { update_id: string }[] }),
    user && !isOwner
      ? supabase.from("follows").select("following_id").eq("follower_id", user.id).eq("following_id", project.artist_id).maybeSingle()
      : Promise.resolve({ data: null }),
    otherIds.length
      ? supabase.from("project_updates").select("project_id, image_url, thumb_url, content_type, created_at").in("project_id", otherIds).order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as { project_id: string; image_url: string | null; thumb_url: string | null; content_type: string; created_at: string }[] }),
  ]);
  const appreciatedIds = new Set((myAppreciations ?? []).map((r) => r.update_id));

  // "More threads from …": each other thread with its pictures in order.
  const more = others
    .filter((p) => p.id !== project.id)
    .map((p) => {
      const ps = (otherPosts ?? []).filter((u) => u.project_id === p.id);
      return {
        id: p.id,
        title: p.title,
        count: ps.length,
        span: threadSpan(ps.map((u) => u.created_at)),
        thumbs: ps.filter((u) => u.image_url || u.content_type === "video").slice(0, 6).map((u) => u.thumb_url ?? u.image_url),
      };
    })
    .filter((t) => t.count > 0)
    .slice(0, 3);

  return (
    <div className="mx-auto max-w-[1600px] px-6 pb-16 pt-[22px] sm:px-12">
      {thanksFits && thanksToken && (
        <ThanksLanding
          token={thanksToken}
          artistName={artistName}
          workTitle={project.title}
          message={thanksFits.message}
          recipientName={thanksFits.recipient_name}
          anonymous={thanksFits.is_anonymous}
          kind={thanksFits.kind}
          signedIn={!!user}
          isMine={thanksFits.is_mine}
          returnPath={`/threads/${project.slug ?? project.id}?thanks=${thanksToken}`}
        />
      )}
      <ThreadHeader thread={thread} isOwner={isOwner} signedIn={!!user} isFollowing={!!follow} thanksHighlightId={thanksFits?.id ?? null} />

      {scroll && <ThreadScrollTo postId={scroll} />}

      <section className="mb-[72px] mt-11">
        <ThreadTimeline
          posts={posts}
          viewer={{ id: user?.id, name: currentUserProfile?.full_name ?? currentUserProfile?.username, username: currentUserProfile?.username, avatarUrl: currentUserProfile?.avatar_url ?? null }}
          isOwner={isOwner}
          appreciatedIds={appreciatedIds}
          canEdit={isOwner || isAdmin}
          threadSlug={project.slug ?? project.id}
          linkImages
        />
        {isOwner && (
          <div className="pl-[72px] sm:pl-[104px]">
            <CreateUpdateModal
              profileId={project.artist_id}
              label="+ Post an update"
              className="inline-flex h-[52px] items-center border border-dashed border-[#A8A29E] px-[18px] text-[14px] text-[#44403C] transition-colors hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-sub)] hover:text-[color:var(--brand)]"
              defaultProjectId={project.id}
              defaultProjectTitle={project.title}
            />
          </div>
        )}
      </section>

      {more.length > 0 && (
        <section className="mt-2 border-t border-foreground pt-3.5">
          <p className="text-[11px] uppercase leading-[14px] tracking-[0.14em]">More threads from {firstName}</p>
          <div className="mt-[18px] grid gap-8 sm:grid-cols-3">
            {more.map((t) => (
              <Link key={t.id} href={`/threads/${t.id}`} className="group block">
                <div className="flex h-24 items-end gap-1.5 overflow-hidden border-b border-[#D6D3D1] pb-2">
                  {t.thumbs.map((src, i) =>
                    src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={src} alt="" loading="lazy" className="block h-[88px] w-auto opacity-75 saturate-[.35] transition duration-300 group-hover:opacity-100 group-hover:saturate-100" />
                    ) : (
                      <span key={i} className="block h-[88px] w-[70px] flex-none bg-[#1c1917]" />
                    ),
                  )}
                </div>
                <b className="mt-2.5 block text-[17px] font-normal leading-6">{t.title}</b>
                <span className="text-[13px] leading-5 text-[color:var(--ink3)]">
                  {t.count} {t.count === 1 ? "post" : "posts"}{t.span && ` · ${t.span}`}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
