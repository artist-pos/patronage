import Link from "next/link";
import { getOpenOpportunitySample } from "@/lib/opportunities";
import { formatFunding } from "@/components/opportunities/OpportunityCard";
import { DeadEnd } from "@/components/layout/DeadEnd";

export default async function OpportunityNotFound() {
  // Never let a failed lookup turn a helpful dead end into an error page.
  const alternatives = await getOpenOpportunitySample(4).catch(() => []);

  return (
    <DeadEnd
      label="Listing unavailable"
      title="This opportunity is no longer listed"
      body="It may have closed, been removed, or the link may be out of date. Plenty of other grants, residencies and open calls are live right now."
      actions={[
        { label: "View all opportunities", href: "/opportunities" },
        { label: "Back to home", href: "/" },
      ]}
    >
      {alternatives.length > 0 && (
        <section className="mt-[72px] border-t border-foreground">
          <div className="pt-3.5 text-xs uppercase tracking-[0.12em] text-[color:var(--ink3)]">Closing soon</div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {alternatives.map((o) => {
              const loc = o.city ? `${o.city}, ${o.country}` : o.country;
              const value =
                o.funding_range?.trim() ||
                (o.funding_amount != null ? formatFunding(o.funding_amount) : null);
              return (
                <Link
                  key={o.id}
                  href={`/opportunities/${o.slug ?? o.id}`}
                  className="block min-w-0 border border-[#E7E5E4] bg-white px-4 py-3.5 transition-colors hover:border-foreground"
                >
                  <span className="block truncate text-[11px] uppercase tracking-[0.08em] text-[color:var(--ink3)]">{o.organiser}</span>
                  <span className="mt-1 block text-base font-medium leading-[22px]">{o.title}</span>
                  <span className="mt-1 block truncate text-[13px] leading-[18px] text-[#57534E]">
                    {[loc === "Global" ? "Open to all" : loc, o.type, value].filter(Boolean).join(" · ")}
                  </span>
                  <span className="block text-[13px] leading-[18px] text-[color:var(--ink3)]">
                    {o.deadline
                      ? `Closes ${new Date(o.deadline + "T00:00:00").toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" })}`
                      : "Rolling deadline"}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </DeadEnd>
  );
}