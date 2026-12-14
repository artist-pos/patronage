import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { ThanksInbox, type ReceivedThanks } from "@/components/thanks/ThanksInbox";

export const metadata: Metadata = { title: "Thanks — Studio" };

interface Row {
  id: string;
  artwork_id: string | null;
  project_id: string | null;
  giver_id: string;
  message: string | null;
  created_at: string;
  hidden_by_recipient?: boolean;
  on_profile?: boolean;
  anonymous_by_recipient?: boolean;
}

/** Every thanks this person has received across Patronage, newest first. */
export default async function StudioThanksPage() {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login?next=/studio/thanks");

  const [receivedRes, pendingRes] = await Promise.all([
    supabase
      .from("thanks")
      .select("id, artwork_id, project_id, giver_id, message, created_at, hidden_by_recipient, on_profile, anonymous_by_recipient")
      .eq("recipient_profile_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.rpc("pending_thanks_for_me"),
  ]);
  const notOn = !!receivedRes.error;
  const received = (receivedRes.data ?? []) as Row[];
  const pending = (Array.isArray(pendingRes.data) ? pendingRes.data : []) as Row[];
  const all = [...received, ...pending];

  const ids = (k: "artwork_id" | "project_id" | "giver_id") => [...new Set(all.map((r) => r[k]).filter(Boolean))] as string[];
  const [givers, works, projects] = await Promise.all([
    ids("giver_id").length ? supabase.from("profiles").select("id, username, full_name").in("id", ids("giver_id")) : Promise.resolve({ data: [] }),
    ids("artwork_id").length
      ? supabase.from("artworks").select("id, slug, title, caption, thumb_url, url, profiles:creator_id (username)").in("id", ids("artwork_id"))
      : Promise.resolve({ data: [] }),
    ids("project_id").length ? supabase.from("projects").select("id, slug, title").in("id", ids("project_id")) : Promise.resolve({ data: [] }),
  ]);
  const giverMap = new Map(((givers.data ?? []) as { id: string; username: string; full_name: string | null }[]).map((g) => [g.id, g]));
  const workMap = new Map(
    ((works.data ?? []) as unknown as { id: string; slug: string | null; title: string | null; caption: string | null; thumb_url: string | null; url: string | null; profiles: { username: string } | null }[]).map((w) => [w.id, w]),
  );
  const projectMap = new Map(((projects.data ?? []) as { id: string; slug: string | null; title: string }[]).map((p) => [p.id, p]));

  const shape = (r: Row, isPending: boolean): ReceivedThanks => {
    const g = giverMap.get(r.giver_id);
    const w = r.artwork_id ? workMap.get(r.artwork_id) : undefined;
    const p = r.project_id ? projectMap.get(r.project_id) : undefined;
    return {
      id: r.id,
      giverName: g?.full_name ?? g?.username ?? "An artist",
      giverUsername: g?.username ?? null,
      workTitle: w ? w.title?.trim() || w.caption?.trim() || "Untitled" : p?.title ?? "A project",
      workHref: w ? `/${w.profiles?.username}/works/${w.slug ?? w.id}` : p ? `/threads/${p.slug ?? p.id}` : null,
      image: w ? w.thumb_url ?? w.url : null,
      message: r.message,
      createdAt: r.created_at,
      pending: isPending,
      hidden: !!r.hidden_by_recipient,
      onProfile: r.on_profile ?? true,
      anonymousByMe: !!r.anonymous_by_recipient,
    };
  };

  return (
    <div className="max-w-[900px]">
      <div className="mb-6">
        <p className="text-[13px] text-[color:var(--ink3)]">People</p>
        <h1 className="text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Thanks</h1>
        <p className="mt-1.5 max-w-[640px] text-[15px] leading-[23px] text-[color:var(--ink2)]">
          Every time someone has thanked you for helping bring their work about.
        </p>
      </div>
      {notOn ? (
        <p className="border border-dashed border-[#C9C4BE] px-5 py-6 text-[14px] text-[color:var(--ink3)]">Thanks aren&rsquo;t switched on yet.</p>
      ) : (
        <ThanksInbox received={received.map((r) => shape(r, false))} pending={pending.map((r) => shape(r, true))} />
      )}
    </div>
  );
}
