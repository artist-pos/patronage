import Link from "next/link";
import type { ProjectThread } from "@/lib/projects";
import { EditProjectHeader } from "@/components/projects/EditProjectHeader";
import { ThanksBlock } from "@/components/thanks/ThanksBlock";
import { getOwnThanks, getPublicThanks } from "@/lib/thanks";
import { FollowButton } from "@/components/profile/FollowButton";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import { CreateUpdateModal } from "@/components/feed/CreateUpdateModal";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

/** "31 Aug to 9 Nov 2026", "29 to 31 Aug 2026", or one date. NZ time. */
export function threadSpan(dates: string[]): string {
  if (dates.length === 0) return "";
  const sorted = [...dates].sort();
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-NZ", { timeZone: "Pacific/Auckland", ...o });
  const a = sorted[0], b = sorted[sorted.length - 1];
  const [ay, by] = [fmt(a, { year: "numeric" }), fmt(b, { year: "numeric" })];
  const [am, bm] = [fmt(a, { month: "short", year: "numeric" }), fmt(b, { month: "short", year: "numeric" })];
  const full = (iso: string) => fmt(iso, { day: "numeric", month: "short", year: "numeric" });
  if (full(a) === full(b)) return full(a);
  if (am === bm) return `${fmt(a, { day: "numeric" })} to ${full(b)}`;
  if (ay === by) return `${fmt(a, { day: "numeric", month: "short" })} to ${full(b)}`;
  return `${full(a)} to ${full(b)}`;
}

/**
 * The R11 thread header: whose threads, the title large, the description,
 * then the artist with the post count and the span. The artist gets Post an
 * update and one Edit (title, description, thanks); everyone else Follow and Share.
 */
export async function ThreadHeader({ thread, isOwner, signedIn, isFollowing, compact = false, thanksHighlightId = null }: {
  thread: ProjectThread;
  isOwner: boolean;
  signedIn: boolean;
  isFollowing: boolean;
  compact?: boolean;
  /** The thanks an emailed link points at. */
  thanksHighlightId?: string | null;
}) {
  const { project, posts } = thread;
  const artistName = project.artist_full_name ?? project.artist_username;
  const count = `${posts.length} ${posts.length === 1 ? "post" : "posts"}`;
  const span = threadSpan(posts.map((p) => p.created_at));
  const cover = posts.find((p) => p.image_url)?.image_url ?? null;
  const h1 = compact
    ? "text-[36px] font-normal leading-[40px] tracking-[-0.02em]"
    : "text-[40px] font-normal leading-[44px] tracking-[-0.025em] sm:text-[56px] sm:leading-[60px]";

  const artistLine = (
    <Link href={`/${project.artist_username}`} className="mt-5 flex w-fit items-center gap-3">
      {project.artist_avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={project.artist_avatar_url} alt="" className="h-9 w-9 object-cover" />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center bg-[#E7E5E4] text-[13px] text-[#57534E]">{artistName.charAt(0).toUpperCase()}</span>
      )}
      <span>
        <span className="block text-[15px] leading-5">{artistName}</span>
        <span className="block text-[13px] leading-5 text-[color:var(--ink3)]">{count}{span && ` · ${span}`}</span>
      </span>
    </Link>
  );
  const crumb = (
    <p className="text-[13px] leading-5 text-[color:var(--ink3)]">
      <Link href={`/${project.artist_username}`} className="hover:text-foreground">{artistName}</Link>
      <span aria-hidden> / </span>Threads
    </p>
  );

  if (isOwner) {
    const target = { projectId: project.id };
    const [thanks, ownThanks] = await Promise.all([getPublicThanks(target), getOwnThanks(target)]);
    return (
      <header>
        {crumb}
        <EditProjectHeader
          projectId={project.id}
          initialTitle={project.title}
          initialDescription={project.description ?? null}
          thanks={thanks}
          ownThanks={ownThanks}
          thanksHighlightId={thanksHighlightId}
          below={artistLine}
          actions={
            <CreateUpdateModal
              profileId={project.artist_id}
              label="Post an update"
              className="btn btn-primary"
              defaultProjectId={project.id}
              defaultProjectTitle={project.title}
            />
          }
        />
      </header>
    );
  }

  return (
    <header>
      {crumb}
      <div className="mt-[18px] flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <div className="min-w-0">
          <h1 className={h1}>{project.title}</h1>
          {project.description && <p className="mt-3.5 max-w-[720px] text-[19px] leading-[28px] text-[#44403C]">{project.description}</p>}
          <ThanksBlock target={{ projectId: project.id }} isOwner={false} highlightId={thanksHighlightId} className="mt-5 max-w-[720px]" />
          {artistLine}
        </div>

        <div className="flex flex-none items-center gap-2">
          <FollowButton followingId={project.artist_id} initialIsFollowing={isFollowing} isAuthenticated={signedIn} />
          <ShareTrigger
            variant="icon"
            className="ui-sq"
            payload={{
              type: "update",
              title: project.title,
              sub: `${artistName} · ${count}`,
              price: null,
              tag: "PROJECT THREAD",
              handle: `@${project.artist_username}`,
              imageUrl: cover,
              shareUrl: `${SITE_URL}/threads/${project.slug ?? project.id}`,
              artistName,
            }}
          />
        </div>
      </div>
    </header>
  );
}