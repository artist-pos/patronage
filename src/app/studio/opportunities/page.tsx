import { readOwnProfile } from "@/lib/supabase/own-profile";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getSavedOpportunities, type SavedWithOpportunity } from "@/lib/saved-opportunities";
import { TYPE_LABELS } from "@/lib/opportunity-constants";
import { ApplicationsTab } from "@/components/dashboard/ApplicationsTab";
import { MarkAppliedButton } from "@/components/studio/MarkAppliedButton";

export const metadata: Metadata = { title: "Opportunities — Studio" };

const TABS = [
  { v: "all", l: "All" },
  { v: "saved", l: "Saved" },
  { v: "applied", l: "Applied" },
  { v: "closed", l: "Closed" },
] as const;
type Tab = (typeof TABS)[number]["v"];

// Old ?of= values from the previous chip filter.
const LEGACY: Record<string, Tab> = { closing: "saved", expired: "closed" };

interface PageProps {
  searchParams: Promise<{ of?: string }>;
}

/** Days until the end of the deadline day; null for rolling calls. */
function daysLeft(deadline: string | null): number | null {
  return deadline ? Math.ceil((new Date(`${deadline}T23:59:59`).getTime() - Date.now()) / 86_400_000) : null;
}

/** Saved and applied calls in one table: the call, when it closes, and where you're up to. */
export default async function StudioOpportunitiesPage({ searchParams }: PageProps) {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const params = await searchParams;
  const raw = params.of ?? "all";
  const tab: Tab = (TABS.some((t) => t.v === raw) ? raw : LEGACY[raw] ?? "all") as Tab;

  const [{ data: profileRow }, saved, applicationsRes] = await Promise.all([
    readOwnProfile<{ full_name: string | null; gst_registered: boolean | null; gst_number: string | null }>(user.id, "full_name, gst_registered, gst_number").then((data) => ({ data })),
    getSavedOpportunities(),
    supabase
      .from("opportunity_applications")
      .select("*, opportunity:opportunities(id, slug, title, organiser, type, deadline, profile_id, pipeline_config, profiles:profile_id(full_name, username))")
      .eq("artist_id", user.id)
      .order("created_at", { ascending: false }),
  ]);
  const applications = applicationsRes.data ?? [];

  const rows = saved.map((s) => {
    const days = daysLeft(s.opportunity.deadline);
    const closed = days !== null && days < 0;
    const stage: Exclude<Tab, "all"> = closed ? "closed" : s.status === "applied" ? "applied" : "saved";
    return { s, days, stage };
  });
  // Open calls by deadline (rolling last), then closed ones newest first.
  rows.sort((a, b) =>
    a.stage === "closed" && b.stage === "closed"
      ? (b.s.opportunity.deadline ?? "").localeCompare(a.s.opportunity.deadline ?? "")
      : a.stage === "closed" ? 1 : b.stage === "closed" ? -1
      : (a.days ?? 9999) - (b.days ?? 9999),
  );
  const counts = {
    all: rows.length,
    saved: rows.filter((r) => r.stage === "saved").length,
    applied: rows.filter((r) => r.stage === "applied").length,
    closed: rows.filter((r) => r.stage === "closed").length,
  };
  const shown = tab === "all" ? rows : rows.filter((r) => r.stage === tab);

  const closesLabel = (s: SavedWithOpportunity, days: number | null) => {
    if (!s.opportunity.deadline) return "Rolling";
    if (days !== null && days < 0) return "Closed";
    const d = new Date(`${s.opportunity.deadline}T12:00:00`);
    const date = d.toLocaleDateString("en-NZ", days !== null && days <= 7 ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "long" });
    if (days === 0) return `${date} · today`;
    return days !== null && days <= 7 ? `${date} · ${days} day${days === 1 ? "" : "s"}` : date;
  };

  return (
    <div className="max-w-[1100px]">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12px] uppercase tracking-[0.12em] text-[color:var(--ink3)]">Find</p>
          <h1 className="text-[32px] font-normal leading-[38px] tracking-[-0.01em]">Opportunities</h1>
        </div>
        <Link href="/opportunities" className="btn btn-outline h-10">Browse opportunities</Link>
      </div>

      <nav aria-label="Opportunities" className="-mb-px flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {TABS.map((t) => (
          <Link
            key={t.v}
            href={t.v === "all" ? "/studio/opportunities" : `/studio/opportunities?of=${t.v}`}
            aria-current={tab === t.v ? "page" : undefined}
            className={`flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-[14px] ${tab === t.v ? "border-foreground text-foreground" : "border-transparent text-[color:var(--ink3)] hover:text-foreground"}`}
          >
            {t.l}
            <span className="text-[12px] text-[#A8A29E]">{counts[t.v]}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <div className="mt-6 border border-dashed border-[#C9C4BE] px-6 py-12 text-center">
          <p className="text-[15px]">
            {tab === "applied" ? "Nothing marked as applied yet." : tab === "closed" ? "Nothing closed yet." : "Nothing saved yet."}
          </p>
          {(tab === "all" || tab === "saved") && (
            <Link href="/opportunities" className="btn btn-primary mt-4">Browse opportunities</Link>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border text-[12px] text-[color:var(--ink3)]">
                <th className="py-3 pr-4 font-normal">Call</th>
                <th className="w-[200px] py-3 pr-4 font-normal">Closes</th>
                <th className="w-[200px] py-3 pr-4 font-normal">Where you&rsquo;re up to</th>
                <th className="w-[120px] py-3 font-normal" />
              </tr>
            </thead>
            <tbody>
              {shown.map(({ s, days, stage }) => {
                const o = s.opportunity;
                const href = `/opportunities/${o.slug ?? o.id}`;
                const routed = o.routing_type === "pipeline" ? `through Patronage${o.organiser ? ` · ${o.organiser}` : ""}` : `external${o.organiser ? ` · ${o.organiser}` : ""}`;
                return (
                  <tr key={s.id} className="border-b border-[#EFEEEC] align-top">
                    <td className="py-3.5 pr-4">
                      <Link href={href} className="text-[15px] hover:underline">{o.title}</Link>
                      <div className="text-[13px] text-[color:var(--ink3)]">{TYPE_LABELS[o.type] ?? o.type} · {routed}</div>
                    </td>
                    <td className={`py-3.5 pr-4 text-[14px] ${days !== null && days >= 0 && days <= 7 ? "text-[color:var(--amber)]" : stage === "closed" ? "text-[color:var(--ink3)]" : ""}`}>
                      {closesLabel(s, days)}
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className={`inline-flex h-[22px] items-center border px-2 text-[12px] ${stage === "applied" ? "border-[color:var(--brand)] text-[color:var(--brand)]" : "border-[#D6D3D1] text-[#44403C]"}`}>
                        {stage === "applied" ? "Applied (you marked it)" : stage === "closed" ? (s.status === "applied" ? "Applied · closed" : "Saved · closed") : "Saved"}
                      </span>
                    </td>
                    <td className="py-3.5 text-right">
                      {stage === "saved" ? <MarkAppliedButton opportunityId={o.id} /> : <Link href={href} className="text-[13px] text-[#57534E] hover:text-foreground">Open</Link>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {applications.length > 0 && (tab === "all" || tab === "applied") && (
        <section className="mt-12">
          <h2 className="mb-3 border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">Applications through Patronage</h2>
          <ApplicationsTab
            initialApplications={applications}
            userId={user.id}
            artistName={profileRow?.full_name ?? null}
            artistGstRegistered={profileRow?.gst_registered ?? false}
            artistGstNumber={profileRow?.gst_number ?? null}
          />
        </section>
      )}
    </div>
  );
}
