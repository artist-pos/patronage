import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getThread } from "@/lib/projects";
import { getProfileById } from "@/lib/profiles";
import { ModalShell } from "@/components/projects/ModalShell";
import { ThreadScrollTo } from "@/components/projects/ThreadScrollTo";
import { ThreadHeader } from "@/components/projects/ThreadHeader";
import { ThreadTimeline } from "@/components/projects/ThreadTimeline";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scroll?: string }>;
}

export default async function ThreadModal({ params, searchParams }: Props) {
  const { id } = await params;
  const { scroll } = await searchParams;

  const supabase = await createClient();
  // Thread content doesn't depend on who's viewing it — fetch it alongside
  // auth instead of behind it.
  const [thread, { data: { user } }] = await Promise.all([
    getThread(id),
    supabase.auth.getUser(),
  ]);
  if (!thread) notFound();

  const { project, posts } = thread;
  const isOwner = user?.id === project.artist_id;

  const [currentUserProfile, { data: myAppreciations }, { data: follow }] = await Promise.all([
    user ? getProfileById(user.id) : Promise.resolve(null),
    // The viewer's own appreciations on this thread's posts (225).
    user && !isOwner && posts.length > 0
      ? supabase.from("update_appreciations").select("update_id").eq("user_id", user.id).in("update_id", posts.map((p) => p.id))
      : Promise.resolve({ data: [] as { update_id: string }[] }),
    user && !isOwner
      ? supabase.from("follows").select("following_id").eq("follower_id", user.id).eq("following_id", project.artist_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const appreciatedIds = new Set((myAppreciations ?? []).map((r) => r.update_id));
  const isAdmin = currentUserProfile?.role === "admin" || currentUserProfile?.role === "owner";

  return (
    <ModalShell wide>
      <ThreadHeader thread={thread} isOwner={isOwner} signedIn={!!user} isFollowing={!!follow} compact />

      {scroll && <ThreadScrollTo postId={scroll} />}

      <div className="mt-11">
        <ThreadTimeline
          posts={posts}
          viewer={{ id: user?.id, name: currentUserProfile?.full_name ?? currentUserProfile?.username, username: currentUserProfile?.username, avatarUrl: currentUserProfile?.avatar_url ?? null }}
          isOwner={isOwner}
          appreciatedIds={appreciatedIds}
          canEdit={isOwner || isAdmin}
          threadSlug={project.slug ?? project.id}
        />
      </div>
    </ModalShell>
  );
}
