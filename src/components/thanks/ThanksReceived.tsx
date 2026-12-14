import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

/**
 * A profile's "Thanks received": the work this person has helped bring about,
 * as other people have recognised it. Only thanks they've chosen to show,
 * and never anonymous ones (thanks_public drops their identity entirely).
 *
 * Under it, "Worked with": the people this thanks connects them to, both
 * ways. Who they've thanked (named on their own work already) and who has
 * thanked them (only thanks they show). Names only, newest first, no counts.
 */
export async function ThanksReceived({ profileId, className = "" }: { profileId: string; className?: string }) {
  const supabase = await createClient();
  const [{ data, error }, { data: given }] = await Promise.all([
    supabase
      .from("thanks_public")
      .select("id, giver_id, artwork_id, project_id, message, created_at")
      .eq("recipient_profile_id", profileId)
      .eq("on_profile", true)
      .order("created_at", { ascending: false })
      .limit(24),
    supabase
      .from("thanks_public")
      .select("recipient_profile_id, created_at")
      .eq("giver_id", profileId)
      .not("recipient_profile_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(48),
  ]);
  if (error) return null;

  const rows = (data ?? []) as { id: string; giver_id: string; artwork_id: string | null; project_id: string | null; message: string | null; created_at: string }[];
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter(Boolean))] as string[];
  // Worked with: both directions, newest first, each person once.
  const links = [
    ...rows.map((r) => ({ id: r.giver_id, at: r.created_at })),
    ...((given ?? []) as { recipient_profile_id: string; created_at: string }[]).map((r) => ({ id: r.recipient_profile_id, at: r.created_at })),
  ]
    .filter((l) => l.id !== profileId)
    .sort((a, b) => b.at.localeCompare(a.at));
  const peopleIds = uniq(links.map((l) => l.id)).slice(0, 24);
  if (rows.length === 0 && peopleIds.length === 0) return null;

  const [givers, works, projects] = await Promise.all([
    supabase.from("profiles").select("id, username, full_name, avatar_url").in("id", uniq([...rows.map((r) => r.giver_id), ...peopleIds])),
    uniq(rows.map((r) => r.artwork_id)).length
      ? supabase.from("artworks").select("id, slug, title, caption, thumb_url, url, hide_from_archive, profiles:creator_id (username)").in("id", uniq(rows.map((r) => r.artwork_id)))
      : Promise.resolve({ data: [] }),
    uniq(rows.map((r) => r.project_id)).length
      ? supabase.from("projects").select("id, slug, title").in("id", uniq(rows.map((r) => r.project_id)))
      : Promise.resolve({ data: [] }),
  ]);
  const g = new Map(((givers.data ?? []) as { id: string; username: string; full_name: string | null; avatar_url: string | null }[]).map((x) => [x.id, x]));
  const people = peopleIds.map((id) => g.get(id)).filter((x): x is NonNullable<typeof x> => !!x);
  const w = new Map(
    ((works.data ?? []) as unknown as { id: string; slug: string | null; title: string | null; caption: string | null; thumb_url: string | null; url: string | null; hide_from_archive: boolean; profiles: { username: string } | null }[]).map((x) => [x.id, x]),
  );
  const p = new Map(((projects.data ?? []) as { id: string; slug: string | null; title: string }[]).map((x) => [x.id, x]));

  const items = rows
    .map((r) => {
      const work = r.artwork_id ? w.get(r.artwork_id) : undefined;
      const proj = r.project_id ? p.get(r.project_id) : undefined;
      if (r.artwork_id && (!work || work.hide_from_archive)) return null;
      if (r.project_id && !proj) return null;
      const giver = g.get(r.giver_id);
      return {
        id: r.id,
        giver: giver?.full_name ?? giver?.username ?? "An artist",
        title: work ? work.title?.trim() || work.caption?.trim() || "Untitled" : proj!.title,
        href: work ? `/${work.profiles?.username}/works/${work.slug ?? work.id}` : `/threads/${proj!.slug ?? proj!.id}`,
        image: work ? work.thumb_url ?? work.url : null,
        message: r.message,
      };
    })
    .filter(Boolean) as { id: string; giver: string; title: string; href: string; image: string | null; message: string | null }[];
  if (items.length === 0 && people.length === 0) return null;

  return (
    <div className={`space-y-10 ${className}`}>
    {items.length > 0 && (
    <section aria-label="Thanks received">
      <h2 className="mb-4 border-b border-foreground pb-2 text-[11px] font-medium uppercase tracking-[0.12em]">Thanks received</h2>
      <ul className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className="group grid grid-cols-[56px_minmax(0,1fr)] gap-3">
              <span className="block h-14 w-14 overflow-hidden bg-[#F0EEEA]">
                {t.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt="" className="h-full w-full object-cover" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] leading-[21px] group-hover:underline">{t.title}</span>
                <span className="block text-[13px] text-[color:var(--ink3)]">Thanks from {t.giver}</span>
                {t.message && <span className="mt-1 line-clamp-2 block text-[13px] leading-[19px] text-[color:var(--ink2)]">&ldquo;{t.message}&rdquo;</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
    )}
    {people.length > 0 && (
      <section aria-label="Worked with">
        <h2 className="mb-4 border-b border-foreground pb-2 text-[11px] font-medium uppercase tracking-[0.12em]">Worked with</h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {people.map((x) => (
            <li key={x.id}>
              <Link href={`/${x.username}`} className="group flex items-center gap-2.5">
                <span className="block h-8 w-8 shrink-0 overflow-hidden bg-[#F0EEEA]">
                  {x.avatar_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.avatar_url} alt="" className="h-full w-full object-cover" />
                  )}
                </span>
                <span className="text-[14px] group-hover:underline">{x.full_name ?? x.username}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    )}
    </div>
  );
}
