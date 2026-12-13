import type { Metadata } from "next";
import { BTN_PRIMARY, WRAP, JsonLd, Crumb, SectionHead, FaqSection } from "@/components/partners/PartnerSections";
import { faqSchema, breadcrumbSchema, SITE, type FaqKey } from "@/lib/partners-content";

const TITLE = "Art for Retirement Villages NZ | Patronage";
const DESCRIPTION =
  "Bring art into retirement villages through site-specific commissions, resident workshops and artist-led programmes. Develop meaningful creative experiences with Patronage.";
const URL = `${SITE}/partners/retirement-villages`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL },
};

const FAQ_KEYS: FaqKey[] = ["early", "beyond", "owns"];

const PILLARS: [string, string, string[]][] = [
  [
    "Art for the place",
    "Site-specific artworks.",
    [
      "Site-specific artworks for entrances, gardens, shared spaces and communal environments.",
      "We work with each village to understand its character, identify opportunities and find artists whose practices belong in the setting.",
    ],
  ],
  [
    "Art with the people",
    "Residents take part.",
    [
      "Artist-led workshops, collaborative commissions and creative programmes that invite residents to participate.",
      "Residents can contribute to the making of an artwork, learn new skills or explore their own creative practices alongside professional artists.",
    ],
  ],
  [
    "A lasting part of the community",
    "The work stays.",
    [
      "The work doesn’t need to end when the programme does.",
      "Completed artworks can become part of the village’s history, with documentation that records the artists, participants and stories behind them.",
    ],
  ],
];

// Client names stay off until each operator agrees to be named.
const OVERVIEWS: [string, string][] = [
  ["Two country-club villages, Waikato and Auckland.", "Six opportunities at each site, and a resident programme in each arts centre."],
  ["A vertical village on the Waitematā.", "Ground, human and sky as the conditions people move through, shaped with mana whenua."],
];

export default function RetirementVillagesPage() {
  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Service",
            serviceType: "Art for retirement villages",
            name: "Art for retirement villages",
            url: URL,
            description: DESCRIPTION,
            provider: { "@type": "Organization", name: "Patronage", url: SITE },
            areaServed: { "@type": "Country", name: "New Zealand" },
          },
          faqSchema(FAQ_KEYS),
          breadcrumbSchema([
            ["Home", "/"],
            ["Partners", "/partners"],
            ["Retirement villages", "/partners/retirement-villages"],
          ]),
        ]}
      />

      <div>
        {/* HERO */}
        <section>
          <div className={`${WRAP} pb-20 pt-16 lg:pb-28 lg:pt-24`}>
            <Crumb label="Retirement villages" />
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
              <h1 className="t-display max-w-[820px] text-[40px] sm:text-[60px]">
                Art for retirement villages, made with the people who live there.
              </h1>
              <div>
                <p className="text-[19px] leading-[1.5] tracking-[-0.01em] text-foreground">
                  A retirement village is more than a collection of buildings. It&rsquo;s a community,
                  with its own stories, relationships and identity.
                </p>
                <p className="t-body mt-3 text-[color:var(--fg-muted)]">
                  Art can help bring that community to life. Patronage works with village operators,
                  residents and artists to create artworks and programmes that give people
                  opportunities to participate, connect and make something lasting.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* THREE PILLARS */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} py-20 lg:py-28`}>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
              {PILLARS.map(([label, title, paras]) => (
                <div key={label} className="bg-white p-6 sm:p-8">
                  <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">{label}</p>
                  <h2 className="t-heading mt-4">{title}</h2>
                  {paras.map((p) => (
                    <p key={p} className="t-body-sm mt-3">
                      {p}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* OVERVIEWS */}
        <section>
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Creative opportunities overviews" title="Read from the masterplan and a walk of the grounds." />
            <div className="mt-12 grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-2">
              {OVERVIEWS.map(([t, b]) => (
                <article key={t} className="border-t border-foreground pt-5">
                  <h3 className="t-heading">{t}</h3>
                  <p className="t-body-sm mt-2 max-w-[520px] text-[color:var(--fg-muted)]">{b}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <div className="border-t border-border">
          <FaqSection keys={FAQ_KEYS} />
        </div>

        {/* CTA */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} flex flex-col gap-8 py-20 lg:flex-row lg:items-center lg:justify-between lg:py-28`}>
            <h2 className="t-display max-w-[720px] text-[32px] sm:text-[44px]">
              Have a village in mind? Let&rsquo;s explore what art could make possible.
            </h2>
            <a href="/partners#contact" className={BTN_PRIMARY}>
              Talk to Blake <span aria-hidden>→</span>
            </a>
          </div>
        </section>
      </div>
    </>
  );
}
