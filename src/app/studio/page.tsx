import { redirect } from "next/navigation";
import Link from "next/link";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { getProfileById } from "@/lib/profiles";
import { getMissingFields, isProfileComplete } from "@/lib/profile-completion";
import { fetchCompletionProfile } from "@/lib/profile-completion.server";
import { getPendingConfirmationCount } from "@/lib/pending-confirmations";
import { getSavedOpportunities, categorizeSaved } from "@/lib/saved-opportunities";
import { getProfileStats } from "@/lib/profileAnalytics";
import { getFollowers } from "@/lib/follows";
import { OpportunityCard } from "@/components/opportunities/OpportunityCard";
import { FollowersTab } from "@/components/analytics/FollowersTab";
import { ProfileViewsChartWrapper } from "@/components/analytics/ProfileViewsChartWrapper";
import { AnalyticsExpandable } from "@/components/analytics/AnalyticsExpandable";
import { getEffectiveRole } from "@/lib/view-as";
import { getUpcomingEvents } from "@/lib/feed";
import { eventDateParts, eventLine } from "@/lib/events";
import { ProvenanceBanner } from "@/components/dashboard/ProvenanceBanner";
import { LEGACY_SECTION_ALIASES } from "./sidebar-config";

const SECTION_TO_ROUTE: Record<string, string> = {
  home:             "/studio",
  works:            "/studio/works",
  feed:             "/studio/feed",
  opportunities:    "/studio/opportunities",
  campaigns:        "/studio/qr-codes",
  "qr-codes":       "/studio/qr-codes",
  "profile-cv":     "/studio/profile",
  profile:          "/studio/profile",
  "support-tiers":  "/studio/support",
  support:          "/studio/support",
  analytics:        "/studio",
  account:          "/studio/account",
  provenance:       "/studio/provenance",
  rooms:            "/studio/exhibitions",
  exhibitions:      "/studio/exhibitions",
  earnings:         "/studio/earnings",
  collection:       "/dashboard/collection",
  messages:         "/messages",
};

interface PageProps {
  searchParams: Promise<{
    section?: string;
    tab?: string;
    [key: string]: string | undefined;
  }>;
}

export default async function StudioHomePage({ searchParams }: PageProps) {
  const params = await searchParams;

  // ── Legacy ?section= redirect ──────────────────────────────────────────
  const rawSection = params.section ?? params.tab;
  if (rawSection) {
    const resolved = LEGACY_SECTION_ALIASES[rawSection] ?? rawSection;
    const dest = SECTION_TO_ROUTE[resolved];
    if (dest && dest !== "/studio") {
      const sub = new URLSearchParams();
      for (const [k, v] of Object.entries(params)) {
        if (k !== "section" && k !== "tab" && v) sub.set(k, v);
      }
      const qs = sub.toString();
      redirect(qs ? `${dest}?${qs}` : dest);
    }
  }

  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const profile = await getProfileById(user.id);
  if (!profile) redirect("/onboarding/role");

  const { effectiveRole } = await getEffectiveRole();
  const role = effectiveRole ?? profile.role;
  const isArtist = role === "artist" || role === "owner" || role === "admin";

  if (isArtist) {
    return <ArtistHome userId={user.id} />;
  }

  if (role === "reviewer") redirect("/review");

  if (role === "partner") {
    // Organisers live on /dashboard. An admin previewing as one is sent to the admin view of it.
    redirect(profile.role === "partner" ? "/dashboard" : "/dashboard?view=partner");
  }

  // Patron (default)
  return <PatronHome />;
}

// ── Artist Home ──────────────────────────────────────────────────────────────

async function ArtistHome({ userId }: { userId: string }) {
  const completionProfile = await fetchCompletionProfile(userId);
  const missingFields = completionProfile ? getMissingFields(completionProfile) : [];
  const profileComplete = completionProfile ? isProfileComplete(completionProfile) : false;

  const [pendingConfirmationCount, savedData, analyticsStats, analyticsFollowers] = await Promise.all([
    getPendingConfirmationCount(userId),
    getSavedOpportunities(),
    getProfileStats(userId, 30),
    getFollowers(userId),
  ]);

  const { closingSoon } = categorizeSaved(savedData);

  return (
    <div className="space-y-10">
      <div className="space-y-1">
        <h2 className="text-[20px] font-normal leading-[26px]">Welcome back</h2>
        <p className="text-sm text-muted-foreground">Your studio at a glance.</p>
      </div>

      {!profileComplete && missingFields.length > 0 && (
        <div className="border border-[#a45a06] bg-[#FBF4EA] px-5 py-4 space-y-2">
          <p className="text-sm font-medium text-amber-900">Finish setting up your profile</p>
          <p className="text-sm text-amber-800">
            Add{" "}
            {missingFields.map((f, i) => (
              <span key={f.key}>
                {i > 0 && ", "}
                <Link href={f.href} className="underline underline-offset-2 hover:text-amber-950 transition-colors">
                  {f.label}
                </Link>
              </span>
            ))}{" "}
            to unlock all features and appear in the directory.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          { href: "/studio/works", label: "My Work", description: "Manage your portfolio and listings" },
          { href: "/studio/feed", label: "Studio Feed", description: "Post updates and project threads" },
          { href: "/studio/opportunities", label: "Opportunities", description: "Saved grants, residencies, and applications" },
          { href: "/studio/profile", label: "Profile & CV", description: "Edit your bio, exhibitions, and press" },
          { href: "/studio/support", label: "Supporters", description: "Configure ways for patrons to support you" },
          { href: "/studio/earnings", label: "Earnings", description: "Track sales and manage payouts" },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="border border-border p-4 space-y-1 hover:border-black transition-colors group"
          >
            <p className="text-sm font-medium group-hover:underline underline-offset-2">{item.label}</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
          </Link>
        ))}
      </div>

      {pendingConfirmationCount > 0 && (
        <div className="flex items-center justify-between border border-[#a45a06] bg-[#FBF4EA] px-4 py-3">
          <p className="text-sm text-amber-900">
            <span className="font-medium">{pendingConfirmationCount}</span> work{pendingConfirmationCount !== 1 ? "s" : ""} need attribution confirmation.
          </p>
          <Link href="/studio/pending-confirmations" className="text-sm text-amber-900 underline underline-offset-2 shrink-0 ml-4">
            Review
          </Link>
        </div>
      )}

      {closingSoon.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="t-section-label">Closing Soon</p>
            <Link href="/studio/opportunities?of=closing" className="text-xs underline underline-offset-2 text-muted-foreground hover:text-foreground transition-colors">
              View all
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {closingSoon.slice(0, 3).map((saved) => (
              <OpportunityCard key={saved.id} opp={saved.opportunity} view="list" />
            ))}
          </div>
        </div>
      )}

      <section className="space-y-4">
        <p className="t-section-label">Analytics</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <AnalyticsSummaryCard label="Profile Views" value={analyticsStats.profileViews30} period="30d" />
          <AnalyticsSummaryCard label="Followers" value={analyticsStats.followersTotal} />
          <AnalyticsSummaryCard label="Artwork Views" value={analyticsStats.artworkViews30} period="30d" />
          <AnalyticsSummaryCard label="Works Added" value={analyticsStats.worksAdded30} period="30d" />
        </div>

        <AnalyticsExpandable>
          <div className="space-y-8">
            <div className="space-y-4">
              <p className="t-section-label">Discovery</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <AnalyticsDetailCard
                  label="Profile Views"
                  value={analyticsStats.profileViews30}
                  prevValue={analyticsStats.profileViewsPrev30}
                  description="Visits to your public profile"
                  period="30d"
                />
                <AnalyticsDetailCard label="CV Downloads" value={analyticsStats.cvClicks30} description="Clicks on your CV link" period="30d" />
                <AnalyticsDetailCard label="Website Clicks" value={analyticsStats.websiteClicks30} description="Clicks through to your website" period="30d" />
              </div>
              <ProfileViewsChartWrapper data={analyticsStats.profileViewsTimeline} days={30} />
            </div>

            <div className="space-y-4 border-t border-border pt-6">
              <p className="t-section-label">Engagement</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <AnalyticsDetailCard label="Artwork Views" value={analyticsStats.artworkViews30} description="Times your portfolio works were opened" period="30d" />
                <AnalyticsDetailCard label="Followers Gained" value={analyticsStats.followersGained30} description="New followers in the last 30 days" />
                <AnalyticsDetailCard label="Works Added" value={analyticsStats.worksAdded30} description="New works added to your portfolio" period="30d" />
              </div>
            </div>

            <div className="space-y-4 border-t border-border pt-6">
              <p className="t-section-label">Career Activity</p>
              <div className="grid grid-cols-2 gap-3">
                <AnalyticsDetailCard label="Applied" value={analyticsStats.opportunitiesApplied} description="Opportunities applied to through Patronage" />
                <AnalyticsDetailCard label="Saved" value={analyticsStats.opportunitiesSaved} description="Opportunities bookmarked" />
              </div>
            </div>

            <div className="space-y-4 border-t border-border pt-6">
              <p className="t-section-label">Audience</p>
              <div className="flex items-end gap-5">
                <div className="space-y-0.5">
                  <p className="text-4xl font-medium tabular-nums">{analyticsStats.followersTotal.toLocaleString()}</p>
                  <p className="t-section-label">Total Followers</p>
                </div>
                {analyticsStats.followersGained30 > 0 && (
                  <p className="text-sm text-green-600 mb-1">+{analyticsStats.followersGained30} this period</p>
                )}
              </div>
              {analyticsFollowers && <FollowersTab followers={analyticsFollowers} />}
            </div>
          </div>
        </AnalyticsExpandable>
      </section>
    </div>
  );
}

// ── Patron Home (R11 Patron home board) ──────────────────────────────────────
// Patrons get events, not opportunities: what's coming up, who they support,
// and what they own.

async function PatronHome() {
  const { supabase, user } = await getServerUser();
  if (!user) redirect("/auth/login");

  const [{ data: me }, provenanceRes, subsRes, ownedRes] = await Promise.all([
    supabase.from("profiles").select("region_id").eq("id", user.id).single(),
    supabase
      .from("provenance_links")
      .select("id, artwork_id, artist_id, artworks(url, caption), artist_profile:artist_id(username, full_name)")
      .eq("patron_id", user.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabase
      .from("support_subscriptions")
      .select("id, amount_cents, currency, tier_type, status, current_period_end, support_tiers!tier_id(title), profiles!recipient_id(full_name, username, avatar_url)")
      .eq("supporter_id", user.id)
      .in("status", ["active", "past_due", "one_off_paid"])
      .order("created_at", { ascending: false })
      .limit(3),
    supabase
      .from("artworks")
      .select("id, url, title, caption, content_type", { count: "exact" })
      .eq("current_owner_id", user.id)
      .neq("creator_id", user.id)
      .order("created_at", { ascending: false })
      .limit(4),
  ]);
  const events = await getUpcomingEvents((me as { region_id: string | null } | null)?.region_id ?? null, 5);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped join rows
  const provenanceLinks = (provenanceRes.data ?? []).map((row: any) => ({
    id: row.id,
    artwork_id: row.artwork_id,
    artwork_url: row.artworks?.url ?? "",
    artwork_caption: row.artworks?.caption ?? null,
    artist_username: row.artist_profile?.username ?? "",
    artist_name: row.artist_profile?.full_name ?? null,
  }));
  type Sub = {
    id: string; amount_cents: number; currency: string; tier_type: string; status: string; current_period_end: string | null;
    support_tiers: { title: string } | { title: string }[] | null;
    profiles: { full_name: string | null; username: string; avatar_url: string | null } | { full_name: string | null; username: string; avatar_url: string | null }[] | null;
  };
  const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);
  const subs = (subsRes.data ?? []) as unknown as Sub[];
  const owned = (ownedRes.data ?? []) as Array<{ id: string; url: string; title: string | null; caption: string | null; content_type: string }>;
  const ownedCount = ownedRes.count ?? owned.length;
  const SH = "mb-3 flex items-baseline justify-between gap-3 border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]";
  const LK = "text-[13px] font-normal normal-case tracking-normal border-b border-[#A8A29E] hover:border-foreground";

  return (
    <div>
      <h1 className="mb-[26px] text-[32px] font-normal leading-[38px] tracking-[-0.01em]">Welcome back</h1>

      {provenanceLinks.length > 0 && (
        <div className="mb-[30px]">
          <h2 className={SH}>Collection verification</h2>
          <ProvenanceBanner links={provenanceLinks} />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          <h2 className={SH}>
            Coming up
            <Link href="/feed?kind=event" className={LK}>All events</Link>
          </h2>
          {events.length === 0 ? (
            <div className="border border-dashed border-[#C9C4BE] px-5 py-4 text-[14px]">
              Nothing coming up yet.{" "}
              <Link href="/feed" className="border-b border-[#A8A29E]">See what’s on Explore</Link>
            </div>
          ) : (
            events.map((e) => {
              const p = eventDateParts(e.date);
              return (
                <Link key={e.id} href={e.href} className="grid grid-cols-[56px_72px_minmax(0,1fr)] items-start gap-4 border-b border-[#EFEEEC] py-3.5 hover:bg-[#F5F4F1]">
                  <span className="text-[12px] uppercase leading-4 tracking-[0.08em] text-[color:var(--ink3)]">
                    <b className="block text-[26px] font-light normal-case leading-8 tracking-normal text-foreground">{p.day}</b>
                    {p.month}
                    <span className="block normal-case tracking-normal">{p.weekday}</span>
                  </span>
                  <span className="block h-[72px] w-[72px] overflow-hidden bg-[#F0EEEA]">
                    {e.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={e.image} alt="" className="h-full w-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] text-[color:var(--ink3)]">{e.label ?? "Event"}{e.host ? ` · ${e.host}` : ""}</span>
                    <span className="block truncate text-[17px] leading-6">{e.title}</span>
                    <span className="block text-[13px] text-[color:var(--ink3)]">{eventLine(e.date, e.time)}{e.venue ? ` · ${e.venue}` : ""}</span>
                  </span>
                </Link>
              );
            })
          )}
        </section>

        <aside>
          <div className="mb-[34px]">
            <h2 className={SH}>
              Your support
              <Link href="/dashboard?tab=subscriptions" className={LK}>All</Link>
            </h2>
            {subs.length === 0 ? (
              <>
                <p className="mb-2.5 text-[14px] text-[color:var(--ink3)]">You haven’t supported any artists yet.</p>
                <Link href="/artists" className="btn btn-outline h-[34px]">Browse artists</Link>
              </>
            ) : (
              subs.map((s) => {
                const a = one(s.profiles);
                const tier = one(s.support_tiers);
                const amt = `$${(s.amount_cents / 100).toFixed(2)}${s.tier_type === "recurring" ? " a month" : ""}`;
                return (
                  <div key={s.id} className="flex items-start gap-3 border-b border-[#EFEEEC] py-3">
                    <span className="h-10 w-10 shrink-0 overflow-hidden bg-[#E7E5E4]">
                      {a?.avatar_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.avatar_url} alt="" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      {a ? <Link href={`/${a.username}`} className="block truncate text-[15px] hover:text-[color:var(--brand)]">{a.full_name ?? a.username}</Link> : <span className="block text-[15px]">An artist</span>}
                      <span className="block text-[13px] text-[color:var(--ink3)]">{tier?.title ?? "Support"} · {amt}</span>
                      {s.status === "active" && s.current_period_end && (
                        <span className="block text-[13px] text-[color:var(--ink3)]">
                          Renews {new Date(s.current_period_end).toLocaleDateString("en-NZ", { day: "numeric", month: "short" })}
                        </span>
                      )}
                    </span>
                    <span className={`shrink-0 text-[12px] ${s.status === "past_due" ? "text-[color:var(--amber)]" : "text-[color:var(--ink3)]"}`}>
                      {s.status === "past_due" ? "Payment due" : s.status === "active" ? "Active" : "Paid"}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div>
            <h2 className={SH}>
              Your collection
              <Link href="/dashboard/collection" className={LK}>Open</Link>
            </h2>
            {owned.length > 0 ? (
              <>
                <div className="grid grid-cols-4 gap-1.5">
                  {owned.map((w) => (
                    <span key={w.id} className="block aspect-square overflow-hidden bg-[#F0EEEA]">
                      {w.content_type === "image" && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={w.url} alt={w.title ?? w.caption ?? ""} className="h-full w-full object-cover" />
                      )}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[13px] text-[color:var(--ink3)]">{ownedCount} work{ownedCount === 1 ? "" : "s"} you own</p>
              </>
            ) : (
              <p className="text-[14px] text-[color:var(--ink3)]">Works you buy or are given appear here, with their records.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

// ── Shared components ────────────────────────────────────────────────────────

function AnalyticsSummaryCard({
  label, value, period,
}: {
  label: string; value: number; period?: string;
}) {
  return (
    <div className="border border-border p-4 space-y-1">
      <p className="text-[28px] font-normal leading-[34px] tracking-[-0.01em] tabular-nums">{value.toLocaleString()}</p>
      <p className="text-xs text-muted-foreground">
        {label}
        {period && <span className="ml-1 opacity-60">· {period}</span>}
      </p>
    </div>
  );
}

function AnalyticsDetailCard({
  label, value, description, period, prevValue,
}: {
  label: string; value: number; description: string; period?: string; prevValue?: number;
}) {
  const diff = prevValue !== undefined ? value - prevValue : null;
  return (
    <div className="border border-black p-5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <p className="text-3xl font-medium tabular-nums">{value.toLocaleString()}</p>
        {diff !== null && diff !== 0 && (
          <span className={`text-xs tabular-nums mt-1.5 ${diff > 0 ? "text-green-600" : "text-muted-foreground"}`}>
            {diff > 0 ? "+" : "−"}{Math.abs(diff).toLocaleString()}
          </span>
        )}
      </div>
      <p className="text-xs font-medium uppercase tracking-widest">{label}</p>
      <p className="text-xs text-muted-foreground leading-relaxed">
        {description}
        {period && <span className="ml-1 opacity-60">· {period}</span>}
      </p>
    </div>
  );
}
