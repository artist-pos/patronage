import Link from "next/link";
import type { Opportunity } from "@/types/database";
import { formatFunding } from "./OpportunityCard";
import { TYPE_LABELS } from "@/lib/opportunity-constants";

function deadlineBits(deadline: string | null): { label: string; cls: string } {
  if (!deadline) return { label: "Open", cls: "text-foreground" };
  const days = Math.ceil((new Date(deadline + "T23:59:59").getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return { label: "Closes today", cls: "text-[color:var(--urgent)]" };
  if (days === 1) return { label: "Tomorrow", cls: "text-[color:var(--urgent)]" };
  if (days <= 14) return { label: `In ${days} days`, cls: "text-[color:var(--warning)]" };
  return { label: `In ${days} days`, cls: "text-foreground" };
}

interface Props {
  opportunity: Opportunity;
  /** Kept for callers; the row layout is already compact on mobile. */
  compact?: boolean;
}

/**
 * The featured listing (paid placement), as one wide row above the grid
 * (R11 Opportunities board): logo well left, "Featured · type · place",
 * title and a one-line summary, closing date on the right.
 */
export function FeaturedOpportunityHero({ opportunity: o }: Props) {
  const d = deadlineBits(o.deadline);
  const funding = o.funding_range?.trim() || (o.funding_amount ? formatFunding(o.funding_amount) : null);
  const href = `/opportunities/${o.slug ?? o.id}`;
  const place = o.city?.trim() || (o.country === "NZ" ? "Aotearoa NZ" : o.country === "AUS" ? "Australia" : o.country);
  const closes = o.deadline
    ? `Closes ${new Date(o.deadline + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short" })}`
    : "Closes";

  return (
    <Link
      href={href}
      className="group grid grid-cols-[96px_minmax(0,1fr)] gap-4 border border-foreground bg-white p-3 transition-colors sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:gap-6 sm:p-4"
    >
      <div className="relative h-24 bg-[#F0EFEC] sm:h-[110px]">
        {o.featured_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={o.featured_image_url} alt={o.title} className="absolute inset-0 h-full w-full object-contain" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[11px] uppercase tracking-[0.08em] text-[color:var(--fg-subtle)]">
            {o.type}
          </span>
        )}
      </div>

      <div className="min-w-0 self-center">
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-ink3">
          Featured · {TYPE_LABELS[o.type] ?? o.type} · {place}
        </p>
        <h2 className="mt-1.5 line-clamp-2 text-[17px] leading-[1.25] tracking-[-0.015em] group-hover:underline group-hover:decoration-[color:var(--border-mid)] group-hover:underline-offset-4 sm:text-[22px]">
          {o.title}
        </h2>
        <p className="mt-0.5 truncate text-[13px] text-ink3">{o.organiser}</p>
        {(o.caption || o.description) && (
          <p className="mt-2 line-clamp-1 text-[14px] text-ink2 max-sm:hidden">{o.caption ?? o.description}</p>
        )}
        {/* Mobile: date under the text */}
        <p className={`mt-1.5 text-[13px] sm:hidden ${d.cls}`}>{d.label}</p>
      </div>

      <div className="hidden min-w-[120px] self-center text-right sm:block">
        <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[color:var(--fg-subtle)]">{closes}</p>
        <p className={`mt-0.5 text-[15px] ${d.cls}`}>{d.label}</p>
        {funding && <p className="mt-2 max-w-[160px] truncate text-[13px] text-ink3">{funding.split(" (")[0]}</p>}
      </div>
    </Link>
  );
}
