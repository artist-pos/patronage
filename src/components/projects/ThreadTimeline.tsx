import type { ThreadPost } from "@/lib/projects";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { LinkCard } from "@/components/ui/LinkCard";
import { NotesSection } from "@/components/projects/NotesSection";
import { PatronageArticleCard } from "@/components/projects/PatronageArticleCard";
import { ArtistProfileLink } from "@/components/projects/ArtistProfileLink";
import { EditUpdateModal } from "@/components/projects/EditUpdateModal";
import { AppreciateButton } from "@/components/feed/AppreciateButton";
import { SaveToBoard } from "@/components/boards/SaveToBoard";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import { ThreadImage } from "@/components/projects/ThreadImage";
import type { CollaboratorProfile } from "@/types/database";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

export interface ThreadViewer {
  id?: string;
  name?: string;
  username?: string;
  avatarUrl?: string | null;
}

/** "31" and "Aug 2026": the day large, the month and year small beneath (R11 thread board). */
function dayParts(iso: string) {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString("en-NZ", { day: "numeric", timeZone: "Pacific/Auckland" }),
    mon: d.toLocaleDateString("en-NZ", { month: "short", year: "numeric", timeZone: "Pacific/Auckland" }),
    full: d.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Pacific/Auckland" }),
  };
}

/**
 * A project thread as the R11 thread board draws it: each post hangs off a
 * date column, its media at its own proportions beside the words, then
 * appreciation, saving, sharing and notes. Used by the thread page, the
 * Explore thread popup and a work's page, so a thread looks the same anywhere.
 * Lays out side by side when there's room (container query), stacked otherwise.
 */
export function ThreadTimeline({ posts, viewer, isOwner, appreciatedIds, canEdit = false, threadSlug }: {
  posts: ThreadPost[];
  viewer: ThreadViewer;
  isOwner: boolean;
  appreciatedIds: Set<string>;
  /** The artist, or an admin: shows Edit on each post. */
  canEdit?: boolean;
  /** For share links to a single post; falls back to the project id. */
  threadSlug?: string;
  /** No longer used: pictures open full screen everywhere. Kept so callers compile. */
  linkImages?: boolean;
}) {
  if (posts.length === 0) return <p className="text-sm text-[color:var(--ink3)]">No posts in this thread yet.</p>;
  return (
    <div className="@container">
      {posts.map((post, i) => (
        <ThreadPostItem
          key={post.id}
          post={post}
          last={i === posts.length - 1}
          viewer={viewer}
          canAppreciate={!isOwner}
          appreciated={appreciatedIds.has(post.id)}
          canEdit={canEdit}
          shareUrl={`${SITE_URL}/threads/${threadSlug ?? post.project_id}?scroll=${post.id}`}
        />
      ))}
    </div>
  );
}

function ThreadPostItem({ post, last, viewer, canAppreciate, appreciated, canEdit, shareUrl }: {
  post: ThreadPost;
  last: boolean;
  viewer: ThreadViewer;
  canAppreciate: boolean;
  appreciated: boolean;
  canEdit: boolean;
  shareUrl: string;
}) {
  const { day, mon, full } = dayParts(post.created_at);
  const artistName = post.artist_full_name ?? post.artist_username;
  const hasMedia =
    !!post.image_url ||
    (post.content_type === "video" && !!(post.video_url || post.embed_url)) ||
    (post.content_type === "audio" && !!(post.audio_url || post.embed_url)) ||
    (post.content_type === "embed" && !!post.embed_url && post.embed_provider !== "Patronage");

  // Portrait pictures leave room for the words beside them early on. Anything
  // wider stays above its words until there's space for both at a decent size.
  const portrait = !!post.image_url && !!post.image_width && !!post.image_height && post.image_height >= post.image_width;
  const beside = portrait
    ? "@3xl:grid-cols-[auto_minmax(320px,1fr)] @3xl:items-start @3xl:gap-12"
    : "@5xl:grid-cols-[auto_minmax(320px,1fr)] @5xl:items-start @5xl:gap-12";

  return (
    <article id={`post-${post.id}`} className="relative scroll-mt-24 pb-14 pl-[72px] @3xl:pb-[72px] @3xl:pl-[104px]">
      {/* Date column, with the line running down to the next post */}
      <div className="absolute left-0 top-0 w-[48px] text-center @3xl:w-[64px]">
        <time dateTime={post.created_at} title={full} className="block">
          <span className="block text-[26px] font-light leading-none tracking-[-0.02em] @3xl:text-[34px]">{day}</span>
          <span className="mt-2 block whitespace-nowrap text-[10px] uppercase leading-3 tracking-[0.16em] text-[#78716c]">{mon}</span>
        </time>
      </div>
      <div
        aria-hidden
        className={`absolute bottom-2.5 left-[24px] top-[64px] w-px @3xl:left-[32px] @3xl:top-[72px] ${last ? "bg-gradient-to-b from-[#A8A29E] from-55% to-transparent" : "bg-[#A8A29E]"}`}
      />

      <div className={hasMedia ? `grid gap-6 ${beside}` : ""}>
        {hasMedia && (
          <div className="min-w-0">
            <Media post={post} artistName={artistName} />
            {post.content_type === "embed" && post.embed_url && post.embed_provider !== "Patronage" && (
              <a href={post.embed_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[13px] text-[color:var(--ink3)] hover:text-foreground">
                {post.embed_provider ?? post.embed_url} ↗
              </a>
            )}
          </div>
        )}

        <div className="min-w-0">
          {canEdit && (
            <div className="flex justify-end">
              <EditUpdateModal
                updateId={post.id}
                contentType={post.content_type}
                initialTitle={post.title}
                initialTldr={post.tldr ?? null}
                initialCaption={post.caption ?? null}
                initialTextContent={post.text_content ?? null}
              />
            </div>
          )}
          {post.title && <h2 className="text-[24px] font-normal leading-[30px] tracking-[-0.015em] @3xl:text-[28px] @3xl:leading-[34px]">{post.title}</h2>}

          {post.content_type === "text" && post.text_content && (
            <div className={post.title ? "mt-3.5" : ""}>
              {post.text_content.split("\n\n").map((para, i) => (
                <p key={i} className="mb-4 text-[17px] leading-[27px] text-[#1c1917] last:mb-0"><LinkifiedText text={para} /></p>
              ))}
            </div>
          )}

          {post.caption && (
            <p className={`whitespace-pre-line text-[17px] leading-[27px] text-[#1c1917] ${post.title || post.text_content ? "mt-3.5" : ""}`}>
              <LinkifiedText text={post.caption} />
            </p>
          )}
          <LinkCard preview={post.link_preview} />

          {post.collaborators && post.collaborators.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[13px] text-[color:var(--ink3)]">Featuring</span>
              {post.collaborators.map((c: CollaboratorProfile) => {
                const cName = c.full_name ?? c.username;
                return (
                  <ArtistProfileLink key={c.id} username={c.username} className="flex items-center gap-1.5 text-[13px] hover:underline underline-offset-2">
                    {c.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.avatar_url} alt="" className="h-5 w-5 object-cover" />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center bg-[#E7E5E4] text-[9px]">{cName.charAt(0).toUpperCase()}</span>
                    )}
                    {cName}
                  </ArtistProfileLink>
                );
              })}
            </div>
          )}

          {post.embed_provider === "Patronage" && post.embed_url && (
            <div className="mt-4"><PatronageArticleCard articleUrl={post.embed_url} /></div>
          )}

          <div className="mt-[22px] flex items-center gap-2">
            {canAppreciate && (
              <AppreciateButton updateId={post.id} appreciated={appreciated} isAuthenticated={!!viewer.id} className="ui-sq" />
            )}
            {canAppreciate && <SaveToBoard itemType="update" itemId={post.id} isAuthenticated={!!viewer.id} className="ui-sq" />}
            <ShareTrigger
              variant="icon"
              className="ui-sq"
              payload={{
                type: "update",
                title: post.title ?? post.caption?.slice(0, 60) ?? "Studio update",
                sub: post.tldr ?? `${artistName} · ${full}`,
                price: null,
                tag: "STUDIO UPDATE",
                handle: `@${post.artist_username}`,
                imageUrl: post.image_url ?? null,
                shareUrl,
                artistName,
              }}
            />
          </div>

          {(post.notes.length > 0 || !!viewer.id) && (
            <div className="mt-[30px]">
              <NotesSection
                initialNotes={post.notes}
                updateId={post.id}
                artistId={post.artist_id}
                currentUserId={viewer.id}
                currentUserName={viewer.name}
                currentUserUsername={viewer.username}
                currentUserAvatarUrl={viewer.avatarUrl ?? null}
                notesOff={post.notes_off}
                defaultOpen
              />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** The post's media at its own proportions: up to 600px tall beside the text, full width when stacked. */
function Media({ post, artistName }: { post: ThreadPost; artistName: string }) {
  if (post.image_url) {
    return (
      <ThreadImage
        src={post.image_url}
        alt={post.caption ?? post.title ?? `Studio update by ${artistName}`}
        width={post.image_width ?? undefined}
        height={post.image_height ?? undefined}
        style={post.image_width && post.image_height ? {
          aspectRatio: `${post.image_width} / ${post.image_height}`,
          // Sized before it loads: a lazy image with no size never starts loading.
          "--thread-img-w": `${Math.round(Math.min(720, post.image_width, (600 * post.image_width) / post.image_height))}px`,
        } as React.CSSProperties : undefined}
        className="block h-auto w-full @3xl:max-h-[600px] @3xl:w-[var(--thread-img-w,auto)] @3xl:max-w-[min(720px,100%)]"
      />
    );
  }
  if (post.content_type === "video" && post.video_url) {
    return (
      <video controls playsInline preload="metadata" src={post.video_url} className="block w-full bg-[#1c1917] @3xl:max-h-[600px] @3xl:w-auto @3xl:max-w-[min(720px,100%)]" />
    );
  }
  if ((post.content_type === "video" || post.content_type === "embed" || post.content_type === "audio") && post.embed_url) {
    return (
      <div className={`w-full max-w-full bg-[#1c1917] @3xl:w-[560px] ${post.content_type === "audio" ? "" : "aspect-video"}`}>
        <iframe
          src={post.embed_url}
          title={post.caption ?? `Media by ${artistName}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full"
          style={post.content_type === "audio" ? { height: 166 } : undefined}
        />
      </div>
    );
  }
  if (post.content_type === "audio" && post.audio_url) {
    return (
      <div className="w-full max-w-full bg-[#1c1917] p-4 @3xl:w-[480px]">
        <audio controls className="w-full" src={post.audio_url} />
      </div>
    );
  }
  return null;
}
