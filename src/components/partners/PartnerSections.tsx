import Link from "next/link";
import { FAQ, FOR_ARTISTS, FOR_ORGANISERS, COMPARISON, type FaqKey } from "@/lib/partners-content";

// Building blocks shared by /partners and its service pages.

export const BTN =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-lg px-5 text-[14px] font-medium tracking-[-0.01em] transition-colors";
export const BTN_PRIMARY = `${BTN} bg-brand text-white hover:opacity-90`;
export const BTN_OUTLINE = `${BTN} border border-foreground text-foreground hover:bg-foreground/5`;
export const TEXT_LINK =
  "inline-flex h-11 items-center gap-1.5 text-[14px] font-medium text-foreground underline decoration-[color:var(--fg-subtle)] underline-offset-4 transition-colors hover:decoration-foreground";

export const WRAP = "mx-auto max-w-[1600px] px-6 sm:px-12";

export function JsonLd({ data }: { data: object[] }) {
  return (
    <>
      {data.map((d, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(d) }} />
      ))}
    </>
  );
}

export function Crumb({ label }: { label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="t-section-label mb-6">
      <Link href="/partners" className="hover:underline">
        Partners
      </Link>{" "}
      / {label}
    </nav>
  );
}

export function SectionHead({ label, title, sub }: { label: string; title: string; sub?: string }) {
  return (
    <>
      <p className="t-section-label mb-3">{label}</p>
      <h2 className="t-display max-w-[760px] text-[32px] sm:text-[44px]">{title}</h2>
      {sub && <p className="t-body mt-5 max-w-[640px] text-[color:var(--fg-muted)]">{sub}</p>}
    </>
  );
}

function NumberedList({ heading, items }: { heading: string; items: [string, string][] }) {
  return (
    <div>
      <h3 className="t-heading">{heading}</h3>
      <ol className="mt-4 border-t border-foreground">
        {items.map(([t, b], i) => (
          <li key={t} className="grid grid-cols-[32px_minmax(0,1fr)] gap-x-3 border-b border-border py-4">
            <span className="pt-0.5 text-xs text-[color:var(--fg-subtle)]">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <p className="text-[15px] font-medium tracking-[-0.01em]">{t}</p>
              <p className="t-body-sm mt-1 text-[color:var(--fg-muted)]">{b}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function BothSidesLists() {
  return (
    <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-20">
      <NumberedList heading="For artists" items={FOR_ARTISTS} />
      <NumberedList heading="For organisers" items={FOR_ORGANISERS} />
    </div>
  );
}

export function ComparisonAndPricing({ pipelineHref }: { pipelineHref: string }) {
  return (
    <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
      <table className="w-full border-collapse text-left text-[14px]">
        <thead>
          <tr className="border-b border-foreground">
            <th scope="col" className="w-[32%] py-3 pr-4 font-normal text-[color:var(--fg-muted)]">
              <span className="sr-only">Step</span>
            </th>
            <th scope="col" className="py-3 pr-4 font-normal text-[color:var(--fg-muted)]">Generic forms</th>
            <th scope="col" className="py-3 font-medium">Patronage</th>
          </tr>
        </thead>
        <tbody>
          {COMPARISON.map(([row, generic, ours]) => (
            <tr key={row} className="border-b border-border align-top">
              <th scope="row" className="py-3 pr-4 font-medium">{row}</th>
              <td className="py-3 pr-4 text-[color:var(--fg-muted)]">{generic}</td>
              <td className="py-3">{ours}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <PricingCards pipelineHref={pipelineHref} className="grid grid-cols-1 gap-2 self-start" />
    </div>
  );
}

export function PricingCards({ pipelineHref, className }: { pipelineHref: string; className: string }) {
  return (
      <div className={className}>
        <div className="bg-feed-bg p-6 sm:p-8">
          <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">Application management</p>
          <p className="mt-3 text-[32px] font-semibold leading-none tracking-[-0.02em]">First round free</p>
          <p className="mt-3 text-[15px]">
            then <b className="font-semibold">$200 NZD</b> per round, plus card processing fee
          </p>
          <p className="t-body-sm mt-4 text-[color:var(--fg-muted)]">
            No annual subscription. No ongoing commitment. Pay when you run an opportunity.
          </p>
          <div className="mt-7">
            <Link href={pipelineHref} className={BTN_PRIMARY}>
              Set up an opportunity <span aria-hidden>→</span>
            </Link>
          </div>
        </div>
        <div className="bg-feed-bg p-6 sm:p-8">
          <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">List an opportunity</p>
          <p className="mt-3 text-[28px] font-semibold leading-none tracking-[-0.02em]">Free</p>
          <p className="t-body-sm mt-3 text-[color:var(--fg-muted)]">Generally reviewed within two business days.</p>
          <div className="mt-6">
            <Link href="/partner/list-free" className={BTN_OUTLINE}>
              List an opportunity <span aria-hidden>→</span>
            </Link>
          </div>
        </div>
      </div>
  );
}

export function FaqSection({ keys }: { keys: FaqKey[] }) {
  return (
    <section>
      <div className={`${WRAP} py-20 lg:py-28`}>
        <SectionHead label="Questions" title="Common questions." />
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-12">
          {keys.map((k) => (
            <div key={k} className="border-t border-border py-5 sm:py-6">
              <h3 className="t-heading">{FAQ[k].q}</h3>
              <p className="t-body-sm mt-2 max-w-[520px] text-[color:var(--fg-muted)]">{FAQ[k].a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TalkCta({ title, body }: { title: string; body: string }) {
  return (
    <section className="bg-feed-bg">
      <div className={`${WRAP} py-20 lg:py-28`}>
        <SectionHead label="Talk to Blake" title={title} sub={body} />
        <div className="mt-8">
          <a href="/partners#contact" className={BTN_PRIMARY}>
            Talk to Blake <span aria-hidden>→</span>
          </a>
        </div>
      </div>
    </section>
  );
}
