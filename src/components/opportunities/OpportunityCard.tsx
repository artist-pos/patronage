import Image from "next/image";
import Link from "next/link";
import type { Opportunity, RecurrencePattern, OpportunityWithMatch } from "@/types/database";
import { SaveButton } from "./SaveButton";
import { OpportunityImageArea } from "./OpportunityImageArea";
import { TYPE_LABELS } from "@/lib/opportunity-constants";

const RECURRENCE_LABELS: Record<RecurrencePattern, string> = {
  monthly:   "Monthly",
  bimonthly: "Every 2 months",
  quarterly: "Quarterly",
  biannual:  "Every 6 months",
  annual:    "Annual",
  custom:    "Recurring",
};

// Tags hidden from cards — still used for filtering/matching, shown on detail page
const HIDDEN_CARD_TAGS = new Set([
  // Career stage
  "Emerging", "Early Career", "Mid-Career", "Established",
  // Eligibility / audience focus
  "Māori", "Pasifika", "Indigenous", "Youth", "International", "Travel", "Research",
]);

export function formatFunding(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(0)}M+`;
  if (amount >= 100_000) return `$${Math.round(amount / 1_000)}k+`;
  if (amount >= 10_000) return `$${Math.round(amount / 1_000)}k`;
  return `$${amount.toLocaleString("en-NZ")}`;
}

function daysLeft(opensAt: string | null, deadline: string | null): string {
  const now = Date.now();
  if (opensAt) {
    const openMs = new Date(opensAt + "T00:00:00").getTime();
    if (openMs > now) {
      const d = Math.ceil((openMs - now) / 86_400_000);
      if (d === 1) return "Opens tomorrow";
      return `Opens in ${d} days`;
    }
  }
  if (!deadline) return "Open";
  const d = Math.ceil((new Date(deadline + "T00:00:00").getTime() - now) / 86_400_000);
  if (d <= 0) return "Closing today";
  if (d === 1) return "1 day left";
  return `${d} days left`;
}

function isClosingSoon(opensAt: string | null, deadline: string | null): boolean {
  if (!deadline) return false;
  const now = Date.now();
  if (opensAt && new Date(opensAt + "T00:00:00").getTime() > now) return false;
  const d = Math.ceil((new Date(deadline + "T00:00:00").getTime() - now) / 86_400_000);
  return d <= 7;
}

function isClosingToday(opensAt: string | null, deadline: string | null): boolean {
  if (!deadline) return false;
  const now = Date.now();
  if (opensAt && new Date(opensAt + "T00:00:00").getTime() > now) return false;
  const d = Math.ceil((new Date(deadline + "T00:00:00").getTime() - now) / 86_400_000);
  return d <= 1;
}

function isPreOpen(opensAt: string | null): boolean {
  if (!opensAt) return false;
  return new Date(opensAt + "T00:00:00").getTime() > Date.now();
}

interface Props {
  opp: Opportunity | OpportunityWithMatch;
  isPreview?: boolean;
  view?: "gallery" | "list";
  /** Pass true for the first few above-fold cards to prioritise LCP. */
  priority?: boolean;
  isAuthenticated?: boolean;
  savedByUser?: boolean;
}

// Deterministic ±2 jitter so clustered scores (e.g. all 72%) look naturally varied
function jitterScore(score: number, oppId: string): number {
  const val = parseInt(oppId.slice(-1), 16); // last hex char → 0–15
  return Math.max(0, Math.min(100, score + (val % 5) - 2));
}

// v2 match pill — mono/600, tinted bg, square (see globals .pill-match-*)
function matchBadgeCls(score: number): string {
  if (score >= 70) return "pill pill-match-strong";
  if (score >= 50) return "pill pill-match-partial";
  return "pill pill-match-weak";
}

// Square bordered tag
const TAG_CLS =
  "border border-border px-1.5 py-0.5 text-xs leading-relaxed text-[color:var(--fg-muted)] whitespace-nowrap";

export function OpportunityCard({ opp, isPreview = false, view = "gallery", priority = false, isAuthenticated = false, savedByUser = false }: Props) {
  const rawScore = "match_score" in opp ? opp.match_score : undefined;
  const matchScore = rawScore !== undefined ? jitterScore(rawScore, opp.id) : undefined;
  const fullReason = "match_reason" in opp ? opp.match_reason : undefined;
  // Truncate at sentence boundary or 80 chars
  const matchReason = fullReason
    ? (fullReason.length > 80 ? fullReason.slice(0, fullReason.indexOf(" ", 70) + 1 || 80).trimEnd() + "…" : fullReason)
    : undefined;
  const closing = isClosingSoon(opp.opens_at ?? null, opp.deadline);
  const urgent = isClosingToday(opp.opens_at ?? null, opp.deadline);
  const preOpen = isPreOpen(opp.opens_at ?? null);
  const isRecurring = opp.is_recurring ?? false;
  const recurringLabel = isRecurring && opp.recurrence_pattern
    ? RECURRENCE_LABELS[opp.recurrence_pattern]
    : isRecurring ? "Recurring" : null;
  // For recurring opps with no deadline, show frequency instead of "Open"
  const days = (!opp.deadline && isRecurring && opp.recurrence_pattern && opp.recurrence_pattern !== "custom")
    ? RECURRENCE_LABELS[opp.recurrence_pattern]
    : daysLeft(opp.opens_at ?? null, opp.deadline);
  const fundingLabel =
    opp.funding_range?.trim() ||
    (opp.funding_amount != null ? formatFunding(opp.funding_amount) : null);

  // Deadline urgency colour — urgent red, ≤7 days amber, otherwise muted
  const daysCls = urgent
    ? "text-[color:var(--urgent)]"
    : closing
      ? "text-[color:var(--warning)]"
      : "text-muted-foreground";

  /* ── List row ── */
  if (view === "list") {
    const row = (
      <div className={`group flex items-center gap-3 border-b bg-white px-3 py-3 transition-colors sm:gap-4 hover:bg-[#F7F6F4] ${opp.is_featured ? "border-b-2 border-foreground" : "border-border"}`}>
        {/* Thumbnail */}
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden border border-border bg-white">
          {opp.featured_image_url ? (
            <Image
              src={opp.featured_image_url}
              alt={opp.title}
              width={56}
              height={56}
              loading={priority ? undefined : "lazy"}
              priority={priority}
              className="w-full h-full object-contain"
              sizes="56px"
            />
          ) : (
            <span className="px-1 text-center text-[9px] uppercase tracking-widest text-muted-foreground">
              {opp.type}
            </span>
          )}
        </div>

        {/* Title + organiser */}
        {/* On mobile the title gets two lines and the deadline moves under it,
            so "Strategic P…" doesn't lose the part that says what the role is. */}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[15px] leading-snug group-hover:underline underline-offset-2 sm:line-clamp-1">
            {opp.title}
          </p>
          <p className="truncate text-xs text-ink3">{opp.organiser}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs sm:hidden">
            <span>{opp.type}</span>
            <span aria-hidden className="text-muted-foreground">·</span>
            <span className={`whitespace-nowrap ${daysCls}`}>{days}</span>
          </p>
        </div>

        {/* Type tag */}
        <span className={`hidden shrink-0 sm:block ${TAG_CLS}`}>{opp.type}</span>

        {/* Recurring badge */}
        {recurringLabel && (
          <span className="hidden shrink-0 whitespace-nowrap bg-foreground px-1.5 py-0.5 text-xs leading-relaxed text-white md:block">
            {recurringLabel}
          </span>
        )}

        {/* Funding */}
        {fundingLabel && (
          <span className="hidden shrink-0 whitespace-nowrap text-[13px] md:block">
            {fundingLabel}
          </span>
        )}

        {/* Days left */}
        <span className={`hidden shrink-0 whitespace-nowrap text-[13px] sm:block ${daysCls}`}>
          {days}
        </span>

        {/* Match score — list view */}
        {matchScore !== undefined && matchScore >= 30 && (
          <span className={`shrink-0 whitespace-nowrap ${matchBadgeCls(matchScore)}`}>
            {matchScore}%
          </span>
        )}
      </div>
    );

    if (isPreview) return row;
    return (
      <Link href={`/opportunities/${opp.slug ?? opp.id}`}>
        {row}
      </Link>
    );
  }

  /* ── Gallery card (R11 Opportunities board) ──
     Logo well on top (contain, never cropped), then type · place, title,
     organiser and summary; a ruled footer carries funding, the closing date
     (red today/tomorrow, amber within a fortnight) and the save pin. */
  const place = opp.city?.trim() || COUNTRY_LABELS[opp.country] || opp.country;
  const eyebrow = [TYPE_LABELS[opp.type] ?? opp.type, place, opp.entry_fee === 0 ? "Free to enter" : null, recurringLabel]
    .filter(Boolean)
    .join(" · ");
  const closesLabel = preOpen
    ? "Opens"
    : opp.deadline
      ? `Closes ${shortDate(opp.deadline)}`
      : "Closes";
  const closesValue = preOpen ? days : closesPhrase(opp.deadline, days);
  const closesCls = urgent
    ? "text-[color:var(--urgent)]"
    : withinFortnight(opp.opens_at ?? null, opp.deadline)
      ? "text-[color:var(--warning)]"
      : "text-foreground";
  const fits = matchReason ?? (matchScore !== undefined && matchScore >= 70 ? "Fits your practice" : null);

  const inner = (
    <article
      className={`group flex h-full flex-col border bg-white transition-colors duration-150 hover:border-border-mid ${
        opp.is_featured ? "border-foreground" : "border-border"
      }`}
    >
      <OpportunityImageArea
        imageUrl={opp.featured_image_url ?? null}
        alt={opp.title}
        type={opp.type}
        priority={priority}
      />

      <div className="flex min-w-0 flex-1 flex-col px-4 pb-3 pt-4 sm:px-5">
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-ink3">{eyebrow}</p>
        <h2 className="mt-1.5 line-clamp-2 text-[17px] leading-[1.3] tracking-[-0.01em] text-foreground group-hover:underline group-hover:decoration-[color:var(--border-mid)] group-hover:underline-offset-4">
          {opp.title}
        </h2>
        <p className="mt-0.5 truncate text-[13px] text-ink3">{opp.organiser}</p>

        {(opp.caption || opp.description) && (
          <p className="mt-2.5 line-clamp-2 text-[14px] leading-[1.5] text-ink2">{opp.caption ?? opp.description}</p>
        )}

        {fits && (
          <p className="mt-3 self-start border border-brand px-2 py-[3px] text-[12px] leading-[1.35] text-brand">
            {fits}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-end gap-6 border-t border-border pt-3">
            {fundingLabel && (
              <div className="min-w-0">
                <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[color:var(--fg-subtle)]">Funding</p>
                <p className="mt-0.5 max-w-[180px] truncate text-[14px] text-foreground">{fundingLabel.split(" (")[0]}</p>
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[color:var(--fg-subtle)]">{closesLabel}</p>
              <p className={`mt-0.5 whitespace-nowrap text-[14px] ${closesCls}`}>{closesValue}</p>
            </div>
            {!isPreview && (
              <div className="-mb-2 -mr-2 ml-auto" onClick={(e) => e.preventDefault()}>
                <SaveButton opportunityId={opp.id} initialSaved={savedByUser} isAuthenticated={isAuthenticated} />
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );

  if (isPreview) return <div className="h-full">{inner}</div>;
  return (
    <Link href={`/opportunities/${opp.slug ?? opp.id}`} className="block h-full">
      {inner}
    </Link>
  );
}

const COUNTRY_LABELS: Record<string, string> = {
  NZ: "Aotearoa NZ",
  AUS: "Australia",
  Global: "Global",
  Online: "Online",
};

function shortDate(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short" });
}

function closesPhrase(deadline: string | null, fallback: string): string {
  if (!deadline) return fallback;
  const d = Math.ceil((new Date(deadline + "T00:00:00").getTime() - Date.now()) / 86_400_000);
  if (d <= 0) return "Closes today";
  if (d === 1) return "Tomorrow";
  return `In ${d} days`;
}

function withinFortnight(opensAt: string | null, deadline: string | null): boolean {
  if (!deadline) return false;
  if (opensAt && new Date(opensAt + "T00:00:00").getTime() > Date.now()) return false;
  const d = Math.ceil((new Date(deadline + "T00:00:00").getTime() - Date.now()) / 86_400_000);
  return d <= 14;
}