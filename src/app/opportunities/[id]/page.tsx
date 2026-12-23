import { Suspense, cache, type ReactNode } from "react";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getOpportunityById, getRedirectedOpportunitySlug, getSimilarOpenOpportunities } from "@/lib/opportunities";
import { getOpportunitySource, sourceKeyForUrl } from "@/lib/opportunity-sources";
import { formatFunding } from "@/components/opportunities/OpportunityCard";
import { AdminEditOpportunityModal } from "@/components/opportunities/AdminEditOpportunityModalDynamic";
import { AdminRejectButton } from "@/components/opportunities/AdminRejectButton";
import { SaveButton } from "@/components/opportunities/SaveButton";
import { FollowButton } from "@/components/profile/FollowButton";
import { ViewTracker } from "@/components/opportunities/ViewTracker";
import { ExitIntentPrompt } from "@/components/opportunities/ExitIntentPrompt";
import { RemindMeCapture } from "@/components/opportunities/RemindMeCapture";
import { summariseOpportunity } from "@/lib/opportunity-summary";
import { eventLine, nzToday } from "@/lib/events";
import { ApplyButton } from "@/components/opportunities/ApplyButton";
import { ExternalApplyCTASection } from "@/components/opportunities/ExternalApplyCTASection";
import { OpportunityHeroImage } from "@/components/opportunities/OpportunityHeroImage";
import { StructuredDescription } from "@/components/opportunities/DescriptionAccordion";
import { createClient } from "@/lib/supabase/server";
import { getServerUser } from "@/lib/supabase/get-server-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { TrackedNavLink } from "@/components/analytics/TrackedNavLink";
import { OpportunityShareMenu } from "@/components/opportunities/OpportunityShareMenu";
import {
  ClosedOpportunityRecovery,
  type RecoverySuggestion,
} from "@/components/opportunities/ClosedOpportunityRecovery";
import { buildOpportunitySharePayload } from "@/lib/opportunity-share";
import type { Opportunity, RecurrencePattern } from "@/types/database";

type RelatedOpp = Pick<Opportunity,
  "id" | "slug" | "title" | "organiser" | "type" | "country" |
  "deadline" | "featured_image_url" | "caption" | "funding_range" | "sub_categories"
>;

function scoreRelated(c: RelatedOpp, opp: Opportunity): number {
  let s = 0;
  if (c.type === opp.type) s += 3;
  if (c.country === opp.country) s += 2;
  const overlap = (c.sub_categories ?? []).filter(
    (d) => (opp.sub_categories ?? []).includes(d)
  ).length;
  if (overlap > 0) s += 1;
  if (c.deadline) {
    const days = Math.ceil((new Date(c.deadline).getTime() - Date.now()) / 86400000);
    if (days > 0 && days <= 7) s += 1;
  }
  return s;
}


function isDeadlineUrgent(deadline: string | null): boolean {
  if (!deadline) return false;
  return (
    Math.ceil((new Date(deadline + "T23:59:59").getTime() - Date.now()) / 86_400_000) <= 14
  );
}

// Deadline annotation for related-opportunity rows (per the v2 handoff:
// red "Xd left" when imminent, amber "Closing soon" inside ten days)
function relatedDeadline(deadline: string | null): { label: string; cls: string } | null {
  if (!deadline) return null;
  const days = Math.ceil(
    (new Date(deadline + "T23:59:59").getTime() - Date.now()) / 86_400_000
  );
  if (days <= 0) return null;
  if (days <= 3) return { label: `${days}d left`, cls: "text-[color:var(--urgent)]" };
  if (days <= 10) return { label: "Closing soon", cls: "text-[color:var(--warning)]" };
  return null;
}

// Key-fact cell — label over value, vertical hairline between cells (no box)
// Mobile: a compact two-column spec list (label | value), one line per fact.
// sm and up: the facts sit in a row divided by hairlines. On mobile the
// wrapper is display:contents so label and value land in the parent grid.
function Fact({ label, value, urgent = false }: { label: string; value: ReactNode; urgent?: boolean }) {
  return (
    <div className="contents sm:mr-8 sm:block sm:border-r sm:border-border sm:pr-8 sm:last:mr-0 sm:last:border-r-0 sm:last:pr-0">
      <div className="pt-[3px] text-xs uppercase tracking-[0.08em] text-[color:var(--fg-subtle)] sm:mb-[5px] sm:pt-0">
        {label}
      </div>
      <div className={`text-[14px] font-medium leading-snug sm:text-base sm:font-semibold ${urgent ? "text-[color:var(--urgent)]" : ""}`}>
        {value}
      </div>
    </div>
  );
}

// Related-opportunity row — white surface on the feed-bg gap backdrop, tint hover
function RelatedRow({ r }: { r: RelatedOpp }) {
  const img = r.featured_image_url
    ? r.featured_image_url
    : null;
  const d = relatedDeadline(r.deadline);
  return (
    <Link
      href={`/opportunities/${r.slug ?? r.id}`}
      className="flex gap-3 bg-card p-3 transition-colors hover:bg-[color:var(--tint)]"
    >
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden bg-white">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt="" className="h-full w-full object-contain" loading="lazy" />
        ) : (
          <span className="px-1 text-center text-[8px] font-semibold uppercase text-[color:var(--fg-subtle)]">
            {r.type}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-1 text-[13px] font-semibold leading-[1.35]">
          {r.title}
          {d && <span className={`font-medium ${d.cls}`}> · {d.label}</span>}
        </div>
        <div className="truncate text-xs text-[color:var(--fg-subtle)]">
          {r.organiser}
        </div>
      </div>
    </Link>
  );
}

function schemaTypeForOpp(type: string): string {
  switch (type) {
    case "Grant":
    case "Commission":
    case "Prize":
    case "Public Art":
      return "MonetaryGrant";
    case "Residency":
      return "EducationalOccupationalProgram";
    case "Job / Employment":
      return "JobPosting";
    case "Studio / Space":
      return "Place";
    case "Open Call":
    case "Display":
    default:
      return "Event";
  }
}

const RECURRENCE_LABELS: Record<RecurrencePattern, string> = {
  monthly:   "Monthly",
  bimonthly: "Every 2 months",
  quarterly: "Quarterly",
  biannual:  "Every 6 months",
  annual:    "Annual",
  custom:    "Custom schedule",
};

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

interface Props {
  params: Promise<{ id: string }>;
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const opp = await getOpportunityById(id);
  if (!opp) return { title: "Opportunity not found" };

  const rawDescription = opp.caption ?? opp.description ?? opp.full_description ?? null;
  const description = rawDescription
    ? rawDescription.length > 155
      ? rawDescription.slice(0, 152) + "…"
      : rawDescription
    : `${opp.type} offered by ${opp.organiser} on Patronage.`;

  // Share previews get the facts, not the prose. Someone glancing at a link in
  // a group chat decides on location, type, money and closing date, so those
  // lead — the descriptive copy is what search results want, not iMessage.
  const rawLocation = opp.city ? `${opp.city}, ${opp.country}` : opp.country;
  const shareDescription =
    [
      rawLocation === "Global" ? "Open to all" : rawLocation,
      opp.type,
      opp.funding_range?.trim() ||
        (opp.funding_amount != null
          ? `$${opp.funding_amount.toLocaleString("en-NZ")}`
          : null),
      opp.deadline
        ? `Closes ${new Date(opp.deadline + "T00:00:00").toLocaleDateString("en-NZ", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}`
        : "Rolling deadline",
    ]
      .filter(Boolean)
      .join(" · ") || description;

  const title = `${opp.title}, ${opp.organiser}`;
  const shareTitle = `${title} | Patronage`;
  const canonicalPath = `/opportunities/${opp.slug ?? opp.id}`;

  // og:image is intentionally left to the route's opengraph-image.tsx, which
  // composes the listing image into a 1200x630 branded card. Naming images
  // here would override it and re-introduce undersized logo previews.
  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
      // The same facts as clean Markdown, for assistants and tools that read it.
      types: { "text/markdown": `${canonicalPath}/md` },
    },
    openGraph: {
      title: shareTitle,
      description: shareDescription,
      url: canonicalPath,
      type: "website",
      siteName: "Patronage",
      locale: "en_NZ",
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: shareDescription,
    },
  };
}

// ─── Skeletons ────────────────────────────────────────────────────────────────

// Secondary actions (Save, Share) share one look so the action bar lines up
// with the 44px apply button beside it.
const ACTION_BTN =
  "inline-flex h-[44px] items-center gap-2 border border-border px-4 text-sm font-medium text-[color:var(--fg-muted)] transition-colors hover:border-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground";

function SaveButtonSkeleton() {
  return <div className="h-[44px] w-[84px] bg-muted animate-pulse" aria-hidden="true" />;
}

function CTASkeleton() {
  return <div className="h-12 w-48 bg-muted animate-pulse" aria-hidden="true" />;
}

// ─── Viewer state ─────────────────────────────────────────────────────────────
// Save, admin and apply islands each render in more than one place, so the
// per-viewer lookups run once per request here and are shared (React.cache).
// Calls cookies() — only ever awaited inside <Suspense> islands.

const getViewerState = cache(async (opportunityId: string) => {
  const { supabase, user } = await getServerUser();
  if (!user) return { user: null, role: null as string | null, isSaved: false, hasApplied: false };

  const [savedResult, profileResult, appResult] = await Promise.all([
    supabase
      .from("user_saved_opportunities")
      .select("id")
      .eq("user_id", user.id)
      .eq("opportunity_id", opportunityId)
      .maybeSingle(),
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase
      .from("opportunity_applications")
      .select("id")
      .eq("opportunity_id", opportunityId)
      .eq("artist_id", user.id)
      .maybeSingle(),
  ]);
  return {
    user,
    role: (profileResult.data?.role ?? null) as string | null,
    isSaved: !!savedResult.data,
    hasApplied: !!appResult.data,
  };
});

// ─── Island 1a: Admin controls (breadcrumb row) ───────────────────────────────

async function AdminActions({ opp }: { opp: Opportunity }) {
  const { role } = await getViewerState(opp.id);
  if (role !== "admin" && role !== "owner") return null;
  return (
    <>
      <AdminRejectButton id={opp.id} />
      <AdminEditOpportunityModal opp={opp} />
    </>
  );
}

// ─── Island 1b: Save (action bar) ─────────────────────────────────────────────

async function SaveAction({ opp }: { opp: Opportunity }) {
  const { user, isSaved } = await getViewerState(opp.id);
  return (
    <SaveButton
      opportunityId={opp.id}
      initialSaved={isSaved}
      isAuthenticated={!!user}
      variant="button"
      className={ACTION_BTN}
    />
  );
}

// ─── Island 1c: Follow the organiser (beside its name) ────────────────────────
// Following an organisation means an email when it posts the next one (223).

async function OrganiserFollow({ organiserId }: { organiserId: string }) {
  const { supabase, user } = await getServerUser();
  if (user?.id === organiserId) return null;
  let following = false;
  if (user) {
    const { data } = await supabase
      .from("follows")
      .select("id")
      .eq("follower_id", user.id)
      .eq("following_id", organiserId)
      .maybeSingle();
    following = !!data;
  }
  return (
    <FollowButton
      followingId={organiserId}
      initialIsFollowing={following}
      isAuthenticated={!!user}
      variant="inline"
    />
  );
}

// ─── Island 1d: How it went (outcome reports, 226) ────────────────────────────
// Totals only, behind thresholds the database enforces: nothing below 3
// reports, response figures from 5 applicants, 1–2 shown as "a few".

async function OutcomeSummary({ opp, isClosed }: { opp: Opportunity; isClosed: boolean }) {
  const supabase = createPublicClient();
  const [{ data: aggRows }, { data: tipRows }] = await Promise.all([
    supabase.rpc("get_opportunity_outcomes", { opp_id: opp.id }),
    supabase.rpc("get_opportunity_tips", { opp_id: opp.id }),
  ]);
  const agg = (aggRows as Array<{ reports: number | null; applied: number | null; heard_back: number | null; typical_weeks: number | null }> | null)?.[0];
  const tips = (tipRows ?? []) as Array<{ tip: string; created_at: string }>;
  const reportHref = `/opportunities/${opp.slug ?? opp.id}/outcome`;
  const hasFigures = !!agg?.reports;

  if (!hasFigures && !isClosed) return null;

  const few = (n: number) => (n === -1 ? "a few" : String(n));
  const figures: string[] = [];
  if (agg?.reports) figures.push(`Reported by ${few(agg.reports)} artists`);
  if (agg?.applied != null && agg.heard_back != null) figures.push(`${few(agg.heard_back)} of ${agg.applied} applicants heard back`);
  if (agg?.typical_weeks != null) figures.push(`typical reply ${agg.typical_weeks} week${agg.typical_weeks === 1 ? "" : "s"} after the deadline`);

  return (
    <section className="mb-9 border-y border-border py-5">
      <h2 className="mb-2 text-xs uppercase tracking-[0.1em] text-[color:var(--fg-subtle)]">How it went</h2>
      {hasFigures ? (
        <p className="text-sm">{figures.join(" · ")}</p>
      ) : (
        <p className="text-sm text-muted-foreground">No reports yet from artists who applied.</p>
      )}
      {tips.length > 0 && (
        <ul className="mt-4 space-y-3">
          {tips.map((t, i) => (
            <li key={i} className="border-l-2 border-border pl-3 text-sm text-[color:var(--fg-muted)]">
              {t.tip}
            </li>
          ))}
        </ul>
      )}
      {isClosed && (
        <Link href={reportHref} className="mt-3 inline-block text-xs underline underline-offset-2 hover:text-foreground">
          Applied? Share how it went
        </Link>
      )}
    </section>
  );
}

// ─── Island 2: Interest (save count + view count) ──────────────────────────────
// Separate from HeaderActions so the count query isn't duplicated.

async function SocialProof({
  opportunityId,
  viewCount,
}: {
  opportunityId: string;
  viewCount: number;
}) {
  const supabase = await createClient();
  // The aggregate view, not the rows: who saved what is private (migration 244).
  const { data: saveRow } = await supabase
    .from("opportunity_save_counts")
    .select("save_count")
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  const saveCount = Number((saveRow as { save_count?: number | string } | null)?.save_count ?? 0);

  if (saveCount === 0 && viewCount === 0) return null;

  // Plain indicators of interest. No badge or ranking is derived from them.
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <p className="text-[11.5px] text-[color:var(--fg-subtle)]">
        {saveCount > 0 && `Saved by ${saveCount} artist${saveCount !== 1 ? "s" : ""}`}
        {saveCount > 0 && viewCount > 0 && " · "}
        {viewCount > 0 && `Viewed ${viewCount} time${viewCount !== 1 ? "s" : ""}`}
      </p>
    </div>
  );
}

// ─── Island 3: User CTA (apply button / already-applied state) ────────────────
// Only rendered for pipeline opportunities. External-URL CTAs are static.

async function UserCTA({
  opportunityId,
  opp,
}: {
  opportunityId: string;
  opp: Opportunity;
}) {
  const { user, role: userRole, hasApplied } = await getViewerState(opportunityId);

  if (!user) {
    const returnTo = `/opportunities/${opp.slug ?? opp.id}`;
    return (
      <TrackedNavLink
        href={`/auth/signup?role=artist&next=${encodeURIComponent(returnTo)}`}
        event="opportunity_apply_click"
        props={{ opportunity_id: opp.id, route: "patronage", signed_in: "false" }}
        className="inline-flex items-center gap-2 bg-brand px-[22px] py-3 text-sm font-medium text-white transition-opacity hover:opacity-85"
      >
        Apply through Patronage
      </TrackedNavLink>
    );
  }

  const isJobOpportunity = opp.type === "Job / Employment";

  // Just enough to decide which state to show — the apply page
  // (/opportunities/[id]/apply) does its own full fetch server-side.
  const isArtist = userRole === "artist" || userRole === "owner";
  const canApply = isArtist || (userRole === "patron" && isJobOpportunity);

  if (hasApplied) {
    return (
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          You have already applied to this opportunity.{" "}
          <Link href="/studio/opportunities?of=applied" className="underline">
            View in dashboard
          </Link>
        </p>
      </div>
    );
  }

  if (canApply) {
    return <ApplyButton opportunityId={opp.id} opportunitySlug={opp.slug} />;
  }

  return null;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function OpportunityPage({ params }: Props) {
  const { id } = await params;

  // getOpportunityById uses createPublicClient() — no cookies() call.
  // This keeps the page shell fully static for PPR pre-rendering.
  let opp = await getOpportunityById(id);
  let isAdminPreview = false;

  if (!opp) {
    const isUuidFallback = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    // A listing whose slug changed (organiser edited, slug regenerated) keeps
    // its old URL working: send it on to where the listing lives now.
    if (!isUuidFallback) {
      const movedTo = await getRedirectedOpportunitySlug(id);
      if (movedTo) permanentRedirect(`/opportunities/${movedTo}`);
    }

    // Fallback: check if this is an admin previewing a pending/draft opp.
    // Admin client is cookie-free; auth check happens inside the Suspense island.
    const adminDb2 = createAdminClient();
    const { data: unpublished } = await adminDb2
      .from("opportunities")
      .select("*")
      .eq(isUuidFallback ? "id" : "slug", id)
      .single();

    if (!unpublished) notFound();

    // Auth check — verify the requester is admin before serving the unpublished opp.
    const supabaseAuth = await createClient();
    const { data: { user } } = await supabaseAuth.auth.getUser();
    if (!user) notFound();
    const { data: prof } = await supabaseAuth.from("profiles").select("role").eq("id", user.id).single();
    if (prof?.role !== "admin" && prof?.role !== "owner") notFound();

    opp = unpublished as NonNullable<typeof opp>;
    isAdminPreview = true;
  }

  // All null paths above call notFound() which throws — opp is always set here
  if (!opp) notFound();

  // A listing is closed once its deadline is behind us, or once it has been
  // deactivated. Either way the reader needs somewhere to go next, so the
  // suggestion query joins the batch below rather than waterfalling after it.
  const todayStr = new Date().toISOString().split("T")[0];
  const isClosed = (!!opp.deadline && opp.deadline < todayStr) || !opp.is_active;

  // Fetch related opportunities + claimed partner profile in parallel — admin client avoids cookies() so PPR stays intact.
  const adminDb = createAdminClient();
  const RELATED_SELECT = "id, slug, title, organiser, type, country, deadline, featured_image_url, caption, funding_range, sub_categories";
  const [allOpenRes, partnerProfileRes, similarOpen] = await Promise.all([
    adminDb.from("opportunities").select(RELATED_SELECT)
      .eq("is_active", true).eq("status", "published")
      .neq("id", opp.id)
      .order("deadline", { ascending: true, nullsFirst: false }).limit(300),
    // The explicitly linked organiser wins; otherwise fall back to whoever posted it.
    (opp.organiser_profile_id ?? opp.profile_id)
      ? adminDb.from("profiles").select("id, username, full_name, avatar_url, role").eq("id", (opp.organiser_profile_id ?? opp.profile_id)!).single()
      : Promise.resolve({ data: null }),
    isClosed ? getSimilarOpenOpportunities(opp, 6) : Promise.resolve([]),
  ]);
  // Only link to the profile if it belongs to a dedicated partner account.
  // Admins, owners, and artists who submitted on behalf of an org should
  // not have their personal profile linked as the organiser.
  const rawPartner = partnerProfileRes.data as { id: string; username: string; full_name: string | null; avatar_url: string | null; role: string } | null;
  const partnerProfile = rawPartner && rawPartner.role === "partner" ? rawPartner : null;
  // Best matches from every other open listing. Ties keep soonest-deadline
  // order (the query is sorted by deadline and Array.sort is stable).
  const allOpen = (allOpenRes.data ?? []) as RelatedOpp[];
  const totalOpen = allOpen.length + 1;
  const related = allOpen
    .map((r) => ({ ...r, _score: scoreRelated(r, opp) }))
    .sort((a, b) => b._score - a._score)
    .slice(0, 6);

  // Redirect UUID-based URLs to the canonical slug URL.
  // Prevents Google from indexing the same page at two different URLs.
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  // Not for an admin previewing an unpublished listing: its slug is still a
  // placeholder until approval, so the preview stays on the id URL.
  if (isUuid && opp.slug && !isAdminPreview) redirect(`/opportunities/${opp.slug}`);

  const fundingLabel =
    opp.funding_range?.trim() ||
    (opp.funding_amount != null ? formatFunding(opp.funding_amount) : null);

  const deadline = opp.deadline
    ? new Date(opp.deadline + "T00:00:00").toLocaleDateString("en-NZ", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;
  const deadlineUrgent = isDeadlineUrgent(opp.deadline);
  const daysLeft = opp.deadline
    ? Math.round((new Date(opp.deadline + "T00:00:00").getTime() - new Date(nzToday() + "T00:00:00").getTime()) / 86_400_000)
    : null;
  const daysLeftLabel =
    daysLeft == null || daysLeft < 0 ? null : daysLeft === 0 ? "Closes today" : daysLeft === 1 ? "Tomorrow" : `${daysLeft} days left`;
  const COUNTRY_NAMES: Record<string, string> = { NZ: "New Zealand", AUS: "Australia", UK: "United Kingdom", US: "United States", EU: "Europe", Global: "Global" };

  const rawLocation = opp.city ? `${opp.city}, ${opp.country}` : opp.country;
  const location = rawLocation === "Global" ? "Open to all countries" : rawLocation;

  // Only the fields the recovery cards render cross the client boundary.
  const recoverySuggestions: RecoverySuggestion[] = similarOpen.map((s) => {
    const loc = s.city ? `${s.city}, ${s.country}` : s.country;
    return {
      id: s.id,
      href: `/opportunities/${s.slug ?? s.id}`,
      title: s.title,
      organiser: s.organiser,
      type: s.type,
      location: loc === "Global" ? "Open to all" : loc,
      value:
        s.funding_range?.trim() ||
        (s.funding_amount != null ? formatFunding(s.funding_amount) : null),
      deadline: s.deadline
        ? new Date(s.deadline + "T00:00:00").toLocaleDateString("en-NZ", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : null,
      imageUrl: s.featured_image_url,
    };
  });

  const isPipeline = opp.routing_type === "pipeline";
  // Only needed for the external-apply retention prompt below — React.cache'd,
  // so this dedupes with the other getServerUser() calls on this page.
  const { user: viewerUser } = await getServerUser();

  // Labelled apply links → one button each. Falls back to the legacy single
  // `url` for scraped/older listings that have no application_links.
  const applyLinks = (
    opp.application_links?.length
      ? opp.application_links
      : opp.url
      ? [{ label: "Apply on Official Site", url: opp.url }]
      : []
  ).filter((l) => l.url?.trim());

  const canonicalUrl = `${SITE_URL}/opportunities/${opp.slug ?? opp.id}`;

  // Attribution for listings taken off another board. Deep-link to the listing
  // on their site where we have it, so the reader can check it at the source;
  // otherwise fall back to the board's homepage.
  const sourceInfo = getOpportunitySource(opp.source);
  const sourceLinkUrl =
    sourceInfo && sourceKeyForUrl(opp.source_url) === sourceInfo.key
      ? (opp.source_url as string)
      : sourceInfo?.url;
  const sharePayload = buildOpportunitySharePayload(opp, canonicalUrl);
  const schemaType = schemaTypeForOpp(opp.type);
  const oppDescription = opp.full_description ?? opp.caption ?? opp.description ?? null;
  const orgNode = {
    "@type": "Organization",
    name: opp.organiser,
    ...(partnerProfile && {
      url: `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz"}/${partnerProfile.username}`,
    }),
  };
  const locationNode = (opp.city || opp.country) ? {
    "@type": "Place",
    name: opp.city ? `${opp.city}, ${opp.country}` : opp.country,
    address: {
      "@type": "PostalAddress",
      ...(opp.city && { addressLocality: opp.city }),
      addressCountry: opp.country,
    },
  } : undefined;

  const typeFields: Record<string, unknown> =
    schemaType === "Event" ? {
      startDate: opp.opens_at ?? opp.deadline,
      ...(opp.deadline && { endDate: opp.deadline }),
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
      organizer: orgNode,
      offers: {
        "@type": "Offer",
        url: opp.url ?? canonicalUrl,
        price: opp.entry_fee ?? "0",
        priceCurrency: opp.entry_fee_currency ?? "NZD",
        availability: "https://schema.org/InStock",
        ...(opp.deadline && { validThrough: opp.deadline }),
      },
    }
    : schemaType === "MonetaryGrant" ? {
      funder: orgNode,
      ...(opp.deadline && { applicationDeadline: opp.deadline }),
      ...(opp.funding_amount != null && {
        amount: { "@type": "MonetaryAmount", value: opp.funding_amount },
      }),
      ...(locationNode && { locationCreated: locationNode }),
    }
    : schemaType === "EducationalOccupationalProgram" ? {
      provider: orgNode,
      ...(opp.opens_at && { startDate: opp.opens_at }),
      ...(opp.deadline && { applicationDeadline: opp.deadline }),
      ...(locationNode && { location: locationNode }),
      educationalProgramMode: "https://schema.org/OnlineOrOffline",
    }
    : schemaType === "JobPosting" ? {
      // Google reads `title` for JobPosting (the shared `name` isn't enough).
      title: opp.title,
      hiringOrganization: orgNode,
      datePosted: opp.created_at.slice(0, 10),
      ...(opp.deadline && { validThrough: opp.deadline }),
      ...(locationNode && { jobLocation: locationNode }),
      employmentType: "CONTRACT",
      directApply: false,
    }
    : {};

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": schemaType,
        "@id": canonicalUrl,
        name: opp.title,
        url: opp.url ?? canonicalUrl,
        mainEntityOfPage: canonicalUrl,
        datePublished: opp.created_at,
        inLanguage: "en-NZ",
        isAccessibleForFree: true,
        publisher: { "@type": "Organization", name: "Patronage", url: SITE_URL },
        ...(oppDescription && { description: oppDescription }),
        ...(opp.featured_image_url && { image: opp.featured_image_url }),
        ...typeFields,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Opportunities", item: `${SITE_URL}/opportunities` },
          { "@type": "ListItem", position: 2, name: opp.title, item: canonicalUrl },
        ],
      },
    ],
  };

  // The apply action, rendered twice: in the action bar under the key facts,
  // and again once the reader reaches the end of the description.
  // Never shown once the deadline has passed or the listing has been deactivated.
  const renderApply = () =>
    isClosed ? null :
    isPipeline ? (
      <Suspense fallback={<CTASkeleton />}>
        <UserCTA opportunityId={opp.id} opp={opp} />
      </Suspense>
    ) : applyLinks.length > 0 ? (
      <ExternalApplyCTASection
        applyLinks={applyLinks}
        opportunityId={opp.id}
        title={opp.title}
        organiser={opp.organiser}
        isAuthenticated={!!viewerUser}
      />
    ) : opp.contact_email ? (
      <a
        href={`mailto:${opp.contact_email}`}
        className="inline-flex items-center gap-2 bg-brand px-[22px] py-3 text-sm font-medium text-white transition-opacity hover:opacity-85"
      >
        Apply via email
      </a>
    ) : null;

  return (
    <div className="mx-auto max-w-[1600px] px-4 pb-20 pt-4 sm:px-6 lg:px-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* ViewTracker fires client-side after idle — does not affect pre-render */}
      {!isAdminPreview && <ViewTracker opportunityId={opp.id} />}
      {!viewerUser && !isClosed && <ExitIntentPrompt opportunityId={opp.id} />}

      {/* Admin preview banner — only shown when accessing a non-published opp */}
      {isAdminPreview && (
        <div className="mb-6 bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-800 flex items-center gap-2">
          <span className="font-semibold">Admin preview</span>
          <span>·</span>
          <span>This opportunity has status <strong>{opp.status}</strong> and is not yet visible to the public.</span>
        </div>
      )}

      {/* ── Breadcrumb + actions row — full width, above the split ──────── */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center gap-1.5 text-xs text-[color:var(--fg-subtle)]">
            <li className="hidden sm:block shrink-0">
              <Link href="/opportunities" className="hover:text-foreground transition-colors">
                Opportunities
              </Link>
            </li>
            <li aria-hidden="true" className="hidden sm:block shrink-0">/</li>
            <li className="shrink-0 text-[color:var(--fg-muted)]">
              <Link
                href={`/opportunities?type=${encodeURIComponent(opp.type)}`}
                className="hover:text-foreground transition-colors"
              >
                {opp.type}
              </Link>
            </li>
            <li aria-hidden="true" className="shrink-0">/</li>
            <li className="text-foreground truncate min-w-0">{opp.title}</li>
          </ol>
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          <Suspense fallback={null}>
            <AdminActions opp={opp} />
          </Suspense>
        </div>
      </div>

      {/* Desktop: main column and related on the left; the facts column spans
          both rows so its box stays pinned until the end of the page. Mobile
          keeps DOM order: main, facts, related. */}
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-14">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">

      {/* ── Featured image — STATIC, borderless per v2 ──────────────────── */}
      {opp.featured_image_url ? (
        <OpportunityHeroImage
          title={opp.title}
          featuredImageUrl={opp.featured_image_url}
          secondaryImageUrl={opp.secondary_image_url}
        />
      ) : (
        /* No image: gradient hero with type + organiser overlay (per handoff) */
        <div
          className="relative mb-6 w-full overflow-hidden aspect-[16/8]"
          style={{ background: "linear-gradient(135deg,#1a3540,#2d5560,#173038)" }}
        >
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="mb-1 text-2xl italic tracking-[-0.01em] text-white/90 line-clamp-2">
              {opp.title}
            </div>
            <div className="text-[40px] font-bold uppercase leading-none tracking-[-0.02em] text-white sm:text-[52px]">
              {opp.type}
            </div>
          </div>
          <div className="absolute bottom-4 left-6">
            <span className="text-xs uppercase text-white/60">{opp.organiser}</span>
          </div>
        </div>
      )}

      {/* ── Eyebrow, title, organiser and disciplines ─────────────────────── */}
      <p className="t-section-label mb-2.5 mt-7">
        {[
          opp.type,
          COUNTRY_NAMES[opp.country] ?? opp.country,
          opp.grant_type,
          opp.recipients_count != null ? `${opp.recipients_count} recipient${opp.recipients_count !== 1 ? "s" : ""}` : null,
          opp.is_recurring ? (opp.recurrence_pattern ? RECURRENCE_LABELS[opp.recurrence_pattern] : "Recurring") : null,
        ].filter(Boolean).join(" · ")}
      </p>
      <h1 className="max-w-[820px] text-[28px] font-normal leading-[34px] tracking-[-0.025em] sm:text-[42px] sm:leading-[46px] sm:tracking-[-0.03em]">{opp.title}</h1>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[15px]">
        {partnerProfile ? (
          <>
            <Link href={`/${partnerProfile.username}`} className="underline decoration-[color:var(--border-mid)] underline-offset-[3px] hover:decoration-foreground">
              {opp.organiser}
            </Link>
            <Suspense fallback={null}>
              <OrganiserFollow organiserId={partnerProfile.id} />
            </Suspense>
          </>
        ) : (
          <span>{opp.organiser}</span>
        )}
        {location && <span className="text-[13px] text-[color:var(--ink3)]">· {location}</span>}
        {(opp.sub_categories ?? []).length > 0 && (
          <span className="flex flex-wrap gap-1.5 sm:ml-2.5">
            {(opp.sub_categories ?? []).map((cat) => (
              <span key={cat} className="ui-pill">{cat}</span>
            ))}
          </span>
        )}
      </div>

      {(opp.caption ?? opp.description) && (
        <p className="mt-[22px] max-w-[740px] whitespace-pre-wrap text-[17px] leading-[27px] text-[#262626] sm:text-[18px] sm:leading-[28px]">
          {opp.caption ?? opp.description}
        </p>
      )}

      {isClosed && (
        <div className="mt-7 border border-border bg-white p-5 text-[17px] font-medium">
          {opp.archived_at
            ? "This opportunity has concluded and is shown here as a record."
            : "Applications for this opportunity have closed."}
        </div>
      )}

      {/* What applying involves, stated plainly: the profile is reused, the
          opportunity-specific material is still the artist’s to write. */}
      {isPipeline && !isClosed && (
        <div className="mt-7 max-w-[560px] border-l-2 border-[color:var(--brand)] pl-4">
          <p className="text-[14px] font-medium">Build your application record</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--fg-muted)]">
            Add your bio, CV and work to your profile once, and use it across opportunities on
            Patronage. For each application, choose the material relevant to that opportunity and
            add anything specific it asks for.
          </p>
        </div>
      )}
      <div className="h-9" />

      {/* ── How it went — DYNAMIC (outcome reports, 226) ─────────────────── */}
      <Suspense fallback={null}>
        <OutcomeSummary opp={opp} isClosed={isClosed} />
      </Suspense>

      {/* ── At a glance — the facts as plain sentences, quotable on their own ── */}
      <div className="mb-8 max-w-[62ch] space-y-1">
        <h2 className="text-xs uppercase tracking-[0.1em] text-[color:var(--fg-subtle)]">
          At a glance
        </h2>
        <p className="text-[14.5px] leading-[1.7]">{summariseOpportunity(opp, todayStr).join(" ")}</p>
      </div>

      {/* ── Description — STATIC ────────────────────────────────────────── */}
      {opp.full_description && opp.full_description !== (opp.caption ?? opp.description) && (
        <div className="mb-8 space-y-3">
          <h2 className="text-xs uppercase tracking-[0.1em] text-[color:var(--fg-subtle)]">
            About
          </h2>
          {/* The lead paragraph already sits under the title; this is the full text. */}
          <StructuredDescription text={opp.full_description} />
        </div>
      )}

      {/* ── Apply again at the end of the description ─────────────────── */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {renderApply()}
        {isPipeline && opp.pipeline_config?.terms_pdf_url && (
          <a
            href={opp.pipeline_config.terms_pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm underline underline-offset-2 text-[color:var(--fg-muted)] hover:text-foreground transition-colors"
          >
            View documents
          </a>
        )}
        {!isPipeline && applyLinks.length > 0 && opp.contact_email && (
          <a
            href={`mailto:${opp.contact_email}`}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
          >
            {opp.contact_email}
          </a>
        )}
      </div>

      {/* ── Closed listing: live alternatives instead of a dead end ──────── */}
      {isClosed && (
        <ClosedOpportunityRecovery
          opportunityId={opp.id}
          suggestions={recoverySuggestions}
        />
      )}

      {/* ── Back link + source attribution — STATIC ─────────────────────── */}
      <div className="mt-9 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border pt-5">
        <Link
          href="/opportunities"
          className="text-[13px] text-[color:var(--fg-muted)] hover:text-foreground transition-colors"
        >
          ← Back to opportunities
        </Link>
        {sourceInfo && (
          <p className="text-xs text-[color:var(--fg-subtle)]">
            Source:{" "}
            <a
              href={sourceLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground transition-colors"
            >
              {sourceInfo.label}
            </a>
          </p>
        )}
      </div>
      </div>{/* end main column */}

      {/* ── Aside: the closing date, the facts, and the actions (pinned on desktop) ── */}
      <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-stretch">
        <div className="border border-border bg-white p-5 sm:p-6 lg:sticky lg:top-[76px]">
          {deadline ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-[color:var(--ink3)]">{isClosed ? "Closed" : "Applications close"}</span>
                {!isClosed && daysLeftLabel && (
                  <span className={`text-[14px] ${deadlineUrgent ? "text-[color:var(--red)]" : daysLeft != null && daysLeft <= 14 ? "text-[color:var(--amber)]" : "text-[color:var(--ink3)]"}`}>
                    {daysLeftLabel}
                  </span>
                )}
              </div>
              <div className="mb-[18px] mt-1 text-[32px] font-normal leading-[38px] tracking-[-0.025em] sm:text-[40px] sm:leading-[44px]">{deadline}</div>
            </>
          ) : (
            <div className="mb-[18px] text-[22px] leading-7">Open, no fixed deadline</div>
          )}
          <dl className="mb-[18px] border-b border-[#EFEEEC]">
            {[
              ["Funding", fundingLabel],
              ["Opens", opp.opens_at ? new Date(opp.opens_at + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" }) : null],
              ["Entry fee", opp.entry_fee === null || opp.entry_fee === undefined ? null : opp.entry_fee === 0 ? "Free" : opp.entry_fee_currency && opp.entry_fee_local != null ? `NZD ~${Math.round(opp.entry_fee)} (${opp.entry_fee_currency} ${opp.entry_fee_local})` : `NZD ${opp.entry_fee}`],
              ["Artist payment", opp.artist_payment_type],
              ["Travel support", opp.travel_support === null || opp.travel_support === undefined ? null : `${opp.travel_support ? "Yes" : "No"}${opp.travel_support && opp.travel_support_details ? ` · ${opp.travel_support_details}` : ""}`],
              ["Location", location],
              [opp.event_label || "Event", opp.event_date && opp.event_date >= nzToday() ? [eventLine(opp.event_date, opp.event_time), opp.event_venue].filter(Boolean).join(" · ") : null],
              ["Schedule", opp.is_recurring && opp.recurrence_pattern ? `${RECURRENCE_LABELS[opp.recurrence_pattern]}${opp.recurrence_open_day && opp.recurrence_close_day ? ` · opens ${opp.recurrence_open_day}, closes ${opp.recurrence_close_day}` : ""}` : null],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k as string} className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 border-t border-[#EFEEEC] py-2.5 text-[14px]">
                  <dt className="text-[13px] text-[color:var(--ink3)]">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
          </dl>

          <div className="flex flex-wrap items-start gap-2">
            {renderApply()}
            <Suspense fallback={<SaveButtonSkeleton />}>
              <SaveAction opp={opp} />
            </Suspense>
            <OpportunityShareMenu
              opportunityId={opp.id}
              title={opp.title}
              url={canonicalUrl}
              location={location}
              type={opp.type}
              value={fundingLabel}
              deadline={deadline}
              payload={sharePayload}
              className={ACTION_BTN}
            />
          </div>
          <div className="mt-3.5 border-t border-[#EFEEEC] pt-3">
            <Suspense fallback={null}>
              <SocialProof opportunityId={opp.id} viewCount={opp.view_count} />
            </Suspense>
          </div>
        </div>
      </aside>

      {/* Below the pinned box on mobile; under the main column on desktop. Kept
          out of the box so the pinned part fits a laptop screen. */}
      {((!viewerUser && !isClosed && opp.deadline && deadline) || related.length > 0) && (
      <div className="flex min-w-0 flex-col gap-12 lg:col-start-1 lg:row-start-2">
        {!viewerUser && !isClosed && opp.deadline && deadline && (
          <RemindMeCapture opportunityId={opp.id} deadlineLabel={deadline} />
        )}
        {related.length > 0 && (
          <div>
            <p className="t-section-label mb-3">Related opportunities</p>
            <div className="grid grid-cols-1 gap-[2px] bg-feed-bg lg:grid-cols-2">
              {related.map((r) => (
                <RelatedRow key={r.id} r={r} />
              ))}
            </div>
            <Link href="/opportunities" className="btn btn-outline mt-3 w-full lg:w-auto">
              All {totalOpen} open opportunities
            </Link>
          </div>
        )}
      </div>
      )}
      </div>{/* end grid */}
    </div>
  );
}
