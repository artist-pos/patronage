import type { Metadata } from "next";
import {
  BTN_PRIMARY,
  WRAP,
  JsonLd,
  Crumb,
  SectionHead,
  FaqSection,
  TalkCta,
} from "@/components/partners/PartnerSections";
import { faqSchema, breadcrumbSchema, SITE, type FaqKey } from "@/lib/partners-content";

const TITLE = "Art Commissioning & Management NZ | Patronage";
const DESCRIPTION =
  "Commission art with Patronage. From creative strategy and artist research to selection, contracts, production and installation across New Zealand.";
const URL = `${SITE}/partners/commissioning`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL },
};

const FAQ_KEYS: FaqKey[] = ["cost", "owns", "beyond", "early"];

const PROCESS: [string, string, string][] = [
  ["Establish the direction", "Site, brief, narrative", "We visit the site, understand the brief, research precedents and develop an artistic narrative. We identify potential locations, opportunities for participation, budgets and timelines."],
  ["Research artists", "On Patronage and beyond", "We look across Patronage and beyond to find artists whose practices, experience and approach suit the commission."],
  ["Invite artists", "A considered group", "A considered group of artists are invited to respond, with an indicative fee, relevant past work and an outline of their approach."],
  ["Involve your team", "Informed, not a vote", "Staff, residents or other stakeholders can review the artists and their work. Their responses inform the selection, without turning the process into a popularity vote."],
  ["Make a recommendation", "A clear basis for the decision", "We present our recommendation alongside artist fees, production requirements and associated costs, giving you a clear basis for the decision."],
  ["Deliver the work", "Agreements to installation", "We coordinate agreements, licensing, production, fabrication, framing, installation and communication between everyone involved."],
];

const MORE = [
  "Artist-led workshops and classes.",
  "Resident or staff participation in the making process.",
  "Collaborative artworks.",
  "Temporary installations and exhibitions.",
  "A programme of work across multiple locations.",
  "Documentation and public artwork records.",
];

const COSTS: [string, string][] = [
  ["Planning and creative strategy", "A fixed fee, quoted up front. Covers site analysis, artistic direction, research, opportunity mapping and the proposed commissioning programme."],
  ["Commission management", "A separate fee of up to 20% of the agreed artwork commissioning budget, on top of the artwork budget."],
  ["Artist fees", "Paid directly to the artist."],
  ["Production and installation", "Fabrication, materials, framing, transport and installation are budgeted separately and charged at cost."],
];

export default function CommissioningPage() {
  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Service",
            serviceType: "Art commissioning",
            name: "Art commissioning and management",
            url: URL,
            description: DESCRIPTION,
            provider: { "@type": "Organization", name: "Patronage", url: SITE },
            areaServed: { "@type": "Country", name: "New Zealand" },
          },
          faqSchema(FAQ_KEYS),
          breadcrumbSchema([
            ["Home", "/"],
            ["Partners", "/partners"],
            ["Commissioning", "/partners/commissioning"],
          ]),
        ]}
      />

      <div>
        {/* HERO */}
        <section>
          <div className={`${WRAP} pb-20 pt-16 lg:pb-28 lg:pt-24`}>
            <Crumb label="Commissioning" />
            <h1 className="t-display max-w-[860px] text-[40px] sm:text-[60px]">
              Commission an artwork, from brief to installation.
            </h1>
            <div className="mt-8 max-w-[640px]">
              <p className="text-[19px] leading-[1.5] tracking-[-0.01em] text-foreground">
                A successful commission starts well before an artist is selected. It starts with
                understanding the place, the people who use it and what the work should contribute.
              </p>
              <p className="t-body mt-5 text-[color:var(--fg-muted)]">
                Patronage develops the artistic direction, finds the right artists and manages the
                commission through to completion. Whether you have a fully formed brief or simply an
                idea, we can help you realise it.
              </p>
              <div className="mt-9">
                <a href="/partners#contact" className={BTN_PRIMARY}>
                  Talk to Blake <span aria-hidden>→</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* PROCESS */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Our process" title="Considered, without being complicated." />
            <ol className="mt-12 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PROCESS.map(([t, k, b], i) => (
                <li key={t} className="flex flex-col bg-white p-6">
                  <span className="text-xs text-[color:var(--fg-subtle)]">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="t-heading mt-6">{t}</h3>
                  <p className="mt-1 text-[12px] text-[color:var(--fg-subtle)]">{k}</p>
                  <p className="t-body-sm mt-3">{b}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* MORE THAN AN ARTWORK */}
        <section>
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead
              label="More than an artwork"
              title="A commission can be an opportunity to involve the people who will live, work or spend time around it."
              sub="Depending on the project, this might include:"
            />
            <ul className="mt-8 grid grid-cols-1 gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
              {MORE.map((m) => (
                <li key={m} className="border-t border-border py-4 text-[15px] tracking-[-0.01em]">
                  {m}
                </li>
              ))}
            </ul>
            <p className="t-body mt-8 max-w-[640px] text-[color:var(--fg-muted)]">
              The artwork becomes part of a wider experience of the place.
            </p>
          </div>
        </section>

        {/* COSTS */}
        <section id="costs" className="scroll-mt-16 border-t border-border">
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Costs" title="Stated up front." />
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-12 lg:grid-cols-4">
              {COSTS.map(([t, b]) => (
                <div key={t} className="border-t border-foreground py-5">
                  <h3 className="t-heading">{t}</h3>
                  <p className="t-body-sm mt-2 text-[color:var(--fg-muted)]">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="border-t border-border">
          <FaqSection keys={FAQ_KEYS} />
        </div>

        <TalkCta
          title="A fully formed brief, or simply an idea?"
          body="Tell us about the place and what you'd like the work to do. Blake replies within two business days."
        />
      </div>
    </>
  );
}
