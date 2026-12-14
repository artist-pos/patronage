import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getArtistUpdates } from "@/lib/feed";
import { getThread } from "@/lib/projects";
import { getProfileById } from "@/lib/profiles";
import { getVisibleNotes } from "@/lib/notes";
import { DISCIPLINE_OPTIONS } from "@/lib/disciplines";
import { eventDateParts, formatEventTime, isEventPast } from "@/lib/events";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { LinkCard } from "@/components/ui/LinkCard";
import { NotesSection } from "@/components/projects/NotesSection";
import { PatronageArticleCard } from "@/components/projects/PatronageArticleCard";
import { ArtistProfileLink } from "@/components/projects/ArtistProfileLink";
import { EditUpdateModal } from "@/components/projects/EditUpdateModal";
import { AppreciateButton } from "@/components/feed/AppreciateButton";
import { SaveToBoard } from "@/components/boards/SaveToBoard";
import { EventRecordPrompt } from "@/components/feed/EventRecordPrompt";
import { ShareTrigger } from "@/components/share/ShareTrigger";
import { FollowButton } from "@/components/profile/FollowButton";
import type { ProjectUpdateWithArtist } from "@/types/database";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";
const TZ = "Pacific/Auckland";
const COUNTRY: Record<string, string> = { NZ: "New Zealand", AUS: "Australia", UK: "United Kingdom", US: "United States", EU: "Europe" };
const KIND: Record<string, string> = { image: "Image", video: "Video", audio: "Audio", text: "Writing", document: "Document", embed: "Link" };
const LAB = "text-[11px] uppercase leading-[14px] tracking-[0.14em]";

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-NZ", { timeZone: TZ, ...o });

/**
 * One post, as the R11 Viewer board lays it out: the work large in a well,
 * what it is and when beneath, then the thread it belongs to and its notes;
 * beside it, who made it, whether they take commissions, and what else
 * they've posted lately. Shared by /projects/[id] and the Explore popup.
 */
export async function PostViewer({ update, popup = false }: { update: ProjectUpdateWithArtist; popup?: boolean }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isOwn = user?.id === update.artist_id;

  const [notes, viewer, artist, thread, recentAll, appreciation, follow] = await Promise.all([
    getVisibleNotes(update.id),
    user ? getProfileById(user.id) : Promise.resolve(null),
    getProfileById(update.artist_id),
    update.project_id ? getThread(update.project_id) : Promise.resolve(null),
    getArtistUpdates(update.artist_id, 7),
    user && !isOwn
      ? supabase.from("update_appreciations").select("update_id").eq("update_id", update.id).eq("user_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    user && !isOwn
      ? supabase.from("follows").select("following_id").eq("follower_id", user.id).eq("following_id", update.artist_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const isAdmin = viewer?.role === "admin" || viewer?.role === "owner";
  const canEdit = isOwn || isAdmin;
  const name = update.artist_full_name ?? update.artist_username;
  const firstWord = name.split(" ")[0];
  const first = firstWord.length > 2 ? firstWord : name;
  const date = fmt(update.created_at, { day: "numeric", month: "short", year: "numeric" });
  const posts = thread?.posts ?? [];
  const pos = posts.findIndex((p) => p.id === update.id);
  const recent = recentAll.filter((r) => r.id !== update.id).slice(0, 6);
  const showCaption = update.content_type !== "text" && !!update.caption;

  const disciplines = (artist?.disciplines ?? [])
    .map((d) => DISCIPLINE_OPTIONS.find((o) => o.value === d)?.label)
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");
  const place = artist?.city ?? (artist?.country ? COUNTRY[artist.country] ?? artist.country : null);
  const meta = [disciplines, artist?.career_stage, place].filter(Boolean).join(" · ");

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-[13px] leading-5 text-[color:var(--ink3)]">
        {popup ? (
          <span>Explore</span>
        ) : (
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5">
              <li><Link href="/artists" className="hover:text-foreground">Artists</Link></li>
              <li aria-hidden>/</li>
              <li><Link href={`/${update.artist_username}`} className="hover:text-foreground">{name}</Link></li>
              <li aria-hidden>/</li>
              <li className="text-foreground">Studio update</li>
            </ol>
          </nav>
        )}
        {thread && pos >= 0 && <span className="hidden sm:inline">Post {pos + 1} of {posts.length} in {thread.project.title}</span>}
      </div>

      <div className="mt-3.5 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">
        <div className="min-w-0">
          <Media update={update} name={name} />

          <div className="mt-[22px] flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
            <div className="min-w-0">
              <span className={`${LAB} text-[#A8A29E]`}>{KIND[update.content_type] ?? "Post"} · {date}</span>
              {update.title && <h1 className="mt-2.5 text-[28px] font-normal leading-[34px] tracking-[-0.02em] sm:text-[34px] sm:leading-[40px]">{update.title}</h1>}
              {showCaption && (
                <p className="mt-3 hidden max-w-[760px] whitespace-pre-line text-[17px] leading-[27px] lg:block"><LinkifiedText text={update.caption!} /></p>
              )}
            </div>
            <div className="flex flex-none items-center gap-2">
              {canEdit && (
                <EditUpdateModal
                  updateId={update.id}
                  contentType={update.content_type}
                  initialTitle={update.title}
                  initialTldr={update.tldr ?? null}
                  initialCaption={update.caption ?? null}
                  initialTextContent={update.text_content ?? null}
                />
              )}
              {!isOwn && <AppreciateButton updateId={update.id} appreciated={!!appreciation.data} isAuthenticated={!!user} className="ui-sq" />}
              {!isOwn && <SaveToBoard itemType="update" itemId={update.id} isAuthenticated={!!user} className="ui-sq" />}
              <ShareTrigger
                variant="icon"
                className="ui-sq"
                payload={{
                  type: "update",
                  title: update.title ?? update.caption?.slice(0, 60) ?? "Studio update",
                  sub: update.tldr ?? `${name} · ${date}`,
                  price: null,
                  tag: "STUDIO UPDATE",
                  handle: `@${update.artist_username}`,
                  imageUrl: update.content_type === "image" ? update.image_url : null,
                  shareUrl: `${SITE_URL}/projects/${update.id}`,
                  artistName: name,
                }}
              />
            </div>
          </div>

          {/* Phones: who made it and what else, before the words (R11 mobile viewer) */}
          <div className="lg:hidden">
            <div className="mt-6 grid grid-cols-[56px_1fr] items-center gap-3 border-t border-border pt-4">
              {update.artist_avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={update.artist_avatar_url} alt="" className="block h-14 w-14 object-cover" />
              ) : (
                <span className="flex h-14 w-14 items-center justify-center bg-[#E7E5E4] text-[20px] text-[#57534E]">{name.charAt(0).toUpperCase()}</span>
              )}
              <div className="min-w-0">
                <ArtistProfileLink username={update.artist_username} className="block text-[18px] leading-6">{name}</ArtistProfileLink>
                {meta && <p className="truncate text-[13px] leading-5 text-[color:var(--ink3)]">{meta}</p>}
              </div>
            </div>
            <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2 [&>*]:h-10 [&>*]:w-full [&>*]:justify-center">
              {!isOwn && !artist?.is_minor && <FollowButton followingId={update.artist_id} initialIsFollowing={!!follow.data} isAuthenticated={!!user} />}
              <Link href={`/${update.artist_username}`} className="btn btn-outline">View profile</Link>
            </div>
            {recent.length > 0 && (
              <>
                <p className={`${LAB} mt-[18px] text-[#A8A29E]`}>Recently from {first}</p>
                <div className="-mx-6 mt-2.5 flex gap-1.5 overflow-x-auto px-6 pb-1">
                  {recent.map((r) => (
                    <Link key={r.id} href={`/projects/${r.id}`} className="block flex-none bg-[#F0EEEA]">
                      {r.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.thumb_url ?? r.image_url} alt={r.title ?? ""} loading="lazy" className="block h-[120px] w-auto max-w-[200px] object-cover opacity-80 saturate-[.35]" />
                      ) : r.content_type === "video" ? (
                        <span className="block h-[120px] w-24 bg-[#1c1917]" />
                      ) : (
                        <span className="block h-[120px] w-[110px] overflow-hidden p-2.5 text-[12px] leading-4 text-[#57534E]">{(r.text_content ?? r.caption ?? "").slice(0, 60)}</span>
                      )}
                    </Link>
                  ))}
                </div>
              </>
            )}
            {showCaption && <p className="mt-[22px] whitespace-pre-line text-[16px] leading-[25px]"><LinkifiedText text={update.caption!} /></p>}
          </div>

          <div className="max-w-[760px] space-y-4 [&:not(:empty)]:mt-5">
            {update.event_date && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F0EEEA] p-4">
                <div>
                  <p className={`${LAB} mb-1.5 text-[color:var(--ink3)]`}>{isEventPast(update.event_date) ? "Event, now over" : "Event"}</p>
                  <p className="text-[15px]">
                    {eventDateParts(update.event_date).long}
                    {update.event_time ? `, ${formatEventTime(update.event_time)}` : ""}
                  </p>
                  {update.event_venue && <p className="mt-0.5 text-[13px] text-[color:var(--ink3)]">{update.event_venue}</p>}
                </div>
                {!isEventPast(update.event_date) && <a href={`/api/updates/${update.id}/ics`} className="btn btn-primary">Add to calendar</a>}
              </div>
            )}
            {isOwn && update.event_date && isEventPast(update.event_date) && !update.event_cv_status && <EventRecordPrompt updateId={update.id} />}
            <LinkCard preview={update.link_preview} />
            {update.collaborators && update.collaborators.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] text-[color:var(--ink3)]">Featuring</span>
                {update.collaborators.map((c) => {
                  const cName = c.full_name ?? c.username;
                  return (
                    <ArtistProfileLink key={c.id} username={c.username} className="flex items-center gap-1.5 text-[13px] underline-offset-2 hover:underline">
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
            {update.embed_provider === "Patronage" && update.embed_url && <PatronageArticleCard articleUrl={update.embed_url} />}
          </div>

          {thread && posts.length > 0 && (
            <section className="mt-8 border-t border-foreground pt-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className={LAB}>In the thread · {thread.project.title}</span>
                <Link href={`/threads/${thread.project.slug ?? thread.project.id}?scroll=${update.id}`} className="flex-none border-b border-[#A8A29E] text-[13px] leading-5">
                  Open the thread
                </Link>
              </div>
              <ol className="mt-[22px]">
                {posts.map((p, i) => {
                  const on = p.id === update.id;
                  const last = i === posts.length - 1;
                  return (
                    <li key={p.id} className="relative pb-[18px] pl-[70px]">
                      <div className="absolute left-0 top-0 w-[52px] text-center">
                        <span className="block text-[20px] font-light leading-none tracking-[-0.02em]">{fmt(p.created_at, { day: "numeric" })}</span>
                        <span className="mt-[5px] block whitespace-nowrap text-[9px] uppercase leading-3 tracking-[0.1em] text-[#78716c]">{fmt(p.created_at, { month: "short", year: "numeric" })}</span>
                      </div>
                      <div aria-hidden className={`absolute bottom-2.5 left-[26px] top-[46px] w-px ${last ? "bg-gradient-to-b from-[#A8A29E] from-55% to-transparent" : "bg-[#A8A29E]"}`} />
                      <Link href={`/projects/${p.id}`} aria-current={on ? "true" : undefined} className="group flex items-start gap-[18px]">
                        {p.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.thumb_url ?? p.image_url} alt="" loading="lazy" className={`block h-[120px] w-auto max-w-[220px] flex-none object-contain ${on ? "outline outline-2 outline-offset-[3px] outline-foreground" : ""}`} />
                        ) : p.content_type === "video" ? (
                          <span className={`block h-[120px] w-24 flex-none bg-[#1c1917] ${on ? "outline outline-2 outline-offset-[3px] outline-foreground" : ""}`} />
                        ) : null}
                        <span className={`mt-1.5 line-clamp-2 max-w-[340px] text-[15px] leading-[21px] group-hover:underline group-hover:underline-offset-[3px] ${on ? "" : "text-[#44403C]"}`}>
                          {p.title || p.caption || p.text_content || "Update"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {(notes.length > 0 || !!user) && (
            <section className="mt-7 max-w-[760px] border-t border-border pt-3">
              <div>
                <NotesSection
                  initialNotes={notes}
                  updateId={update.id}
                  artistId={update.artist_id}
                  currentUserId={user?.id}
                  currentUserName={viewer?.full_name ?? viewer?.username}
                  currentUserUsername={viewer?.username}
                  currentUserAvatarUrl={viewer?.avatar_url ?? null}
                  notesOff={update.notes_off}
                  defaultOpen
                />
              </div>
            </section>
          )}
        </div>

        <aside className="hidden min-w-0 lg:block">
          <ArtistProfileLink username={update.artist_username} className="block w-fit">
            {update.artist_avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={update.artist_avatar_url} alt={name} className="block h-24 w-24 object-cover" />
            ) : (
              <span className="flex h-24 w-24 items-center justify-center bg-[#E7E5E4] text-[32px] text-[#57534E]">{name.charAt(0).toUpperCase()}</span>
            )}
          </ArtistProfileLink>
          <ArtistProfileLink username={update.artist_username} className="mt-3.5 block text-[24px] leading-[30px]">{name}</ArtistProfileLink>
          {meta && <p className="text-[13px] leading-5 text-[color:var(--ink3)]">{meta}</p>}
          {artist?.bio && <p className="mt-3.5 line-clamp-5 text-[15px] leading-[23px] text-[#44403C]">{artist.bio}</p>}
          <div className="mt-[18px] grid auto-cols-fr grid-flow-col gap-2 [&>*]:h-10 [&>*]:w-full [&>*]:justify-center">
            {!isOwn && !artist?.is_minor && <FollowButton followingId={update.artist_id} initialIsFollowing={!!follow.data} isAuthenticated={!!user} />}
            <Link href={`/${update.artist_username}`} className="btn btn-outline">View profile</Link>
          </div>

          {artist?.open_for_commissions && !artist.is_minor && (
            <div className="mt-[22px] border-t border-border pt-3">
              <span className={LAB}>Open for commissions</span>
              {artist.commission_info && <p className="mt-1.5 line-clamp-4 text-[14px] leading-[21px] text-[#44403C]">{artist.commission_info}</p>}
              {!isOwn && (
                <Link href={`/${update.artist_username}#commissions`} className="mt-1.5 inline-block border-b border-[#A8A29E] text-[13px] leading-5">Enquire</Link>
              )}
            </div>
          )}

          {recent.length > 0 && (
            <div className="mt-[22px] border-t border-border pt-3">
              <div className="flex justify-between">
                <span className={LAB}>Recently from {first}</span>
                <span className="text-[13px] leading-[14px] text-[color:var(--ink3)]">Newest first</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5 lg:grid-cols-2">
                {recent.map((r) => {
                  const label = r.title || r.caption?.slice(0, 60) || KIND[r.content_type] || "Update";
                  return (
                    <Link key={r.id} href={`/projects/${r.id}`} className="group relative block aspect-square overflow-hidden bg-[#F0EEEA]">
                      {r.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.thumb_url ?? r.image_url} alt="" loading="lazy" className="block h-full w-full object-cover opacity-70 saturate-[.25] transition duration-300 group-hover:opacity-100 group-hover:saturate-100" />
                      ) : r.content_type === "video" ? (
                        <span className="absolute inset-0 bg-[#1c1917] opacity-80" />
                      ) : (
                        <span className="absolute inset-0 overflow-hidden p-3 text-[13px] leading-[18px] text-[#57534E]">{(r.text_content ?? r.caption ?? "").slice(0, 70)}</span>
                      )}
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2.5 pb-2 pt-[22px] text-[12px] leading-4 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        {label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/** The media in its well: pictures contained with a margin, video and sound on dark, writing set large. */
function Media({ update, name }: { update: ProjectUpdateWithArtist; name: string }) {
  const { content_type, image_url, audio_url, video_url, text_content, embed_url, embed_provider } = update;
  if (image_url) {
    return (
      <div className="relative -mx-6 aspect-[4/3] bg-[#F0EEEA] sm:mx-0 lg:aspect-auto lg:h-[640px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image_url} alt={update.caption ?? `Studio update by ${name}`} className="absolute inset-4 h-[calc(100%-32px)] w-[calc(100%-32px)] object-contain sm:inset-9 sm:h-[calc(100%-72px)] sm:w-[calc(100%-72px)]" />
      </div>
    );
  }
  if (content_type === "video" && video_url) {
    return (
      <div className="flex items-center justify-center bg-[#1c1917] lg:h-[640px]">
        <video controls playsInline preload="metadata" src={video_url} className="max-h-full w-full" />
      </div>
    );
  }
  if ((content_type === "video" || content_type === "embed") && embed_url && embed_provider !== "Patronage") {
    return (
      <div>
        <div className="aspect-video bg-[#1c1917]">
          <iframe src={embed_url} title={update.caption ?? `Media by ${name}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen className="h-full w-full" />
        </div>
        {content_type === "embed" && (
          <a href={embed_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[13px] text-[color:var(--ink3)] hover:text-foreground">
            {embed_provider ?? embed_url} ↗
          </a>
        )}
      </div>
    );
  }
  if (content_type === "audio" && (audio_url || embed_url)) {
    return (
      <div className="flex flex-col justify-center gap-4 bg-[#1c1917] p-8 text-white lg:min-h-[320px]">
        {update.caption && <p className="text-[15px] leading-relaxed">{update.caption}</p>}
        {audio_url ? (
          <audio controls className="w-full" src={audio_url} />
        ) : (
          <iframe src={embed_url!} title={`Audio by ${name}`} height={166} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" className="w-full" />
        )}
      </div>
    );
  }
  if (content_type === "text" && text_content) {
    return (
      <div className="flex items-center justify-center bg-[#F0EEEA] px-6 py-12 sm:px-16 lg:min-h-[640px] lg:px-[120px]">
        {/* A line or two reads as a statement; anything longer is read, so it's set as text. */}
        <div
          className={`max-w-[640px] text-[#1c1917] ${
            text_content.length <= 140
              ? "text-[22px] leading-[32px] tracking-[-0.01em] sm:text-[30px] sm:leading-[42px]"
              : "text-[17px] leading-[28px] sm:text-[19px] sm:leading-[31px]"
          }`}
        >
          {text_content.split("\n\n").map((para, i) => (
            <p key={i} className="mb-5 whitespace-pre-line last:mb-0"><LinkifiedText text={para} /></p>
          ))}
        </div>
      </div>
    );
  }
  return null;
}
