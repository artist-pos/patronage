import Link from "next/link";
import type { Metadata } from "next";
import { PartnerContactForm } from "@/components/partners/PartnerContactForm";
import { OpenCallAnimation } from "@/components/partners/OpenCallAnimation";
import {
  BTN_PRIMARY,
  BTN_OUTLINE,
  TEXT_LINK,
  WRAP,
  JsonLd,
  SectionHead,
  BothSidesLists,
  ComparisonAndPricing,
} from "@/components/partners/PartnerSections";
import { breadcrumbSchema, SITE } from "@/lib/partners-content";
import { getOpenCallAnimMedia, getPartnersGallery } from "@/lib/open-call-anim-media";
import { getServerUser } from "@/lib/supabase/get-server-user";

// Two things Patronage does for organisations, stated up front and then
// given a section each: commissioning art, and application management for
// the opportunities organisations run themselves.

const TITLE = "Public Art & Art Commissioning NZ | Patronage";
const DESCRIPTION =
  "Art commissioning, creative strategy and application management for developments, workplaces, retirement villages, councils and arts organisations across Aotearoa.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE}/partners` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE}/partners` },
};

// The case study is hidden until the work is installed and photographed.
// It names the client once Rabobank has approved it.
const SHOW_CASE_STUDY = false;
const CASE_STUDY_NAMED = false;
const CASE_CLIENT = CASE_STUDY_NAMED ? "Rabobank · Te Puke" : "A bank branch · Te Puke";

// Sections sit under the sticky header (52/61px) plus the path bar.
const ANCHOR = "scroll-mt-[104px] sm:scroll-mt-[113px]";

function LegacyAnchors({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => (
        <span key={id} id={id} aria-hidden className={`block ${ANCHOR}`} />
      ))}
    </>
  );
}

const PATHS = [
  {
    n: "01",
    title: "Commission art",
    body: "We develop the creative direction, find the right artists and manage the commission, from the first idea through to installation.",
    points: ["Creative direction and planning", "Artist research and selection", "Delivery and documentation"],
    href: "#commission",
    cta: "Explore commissioning",
    note: "For developments, workplaces, villages and public spaces",
  },
  {
    n: "02",
    title: "Application management",
    body: "Run grants, residencies, commissions and open calls on Patronage. Artists apply with their profile; you review, decide and deliver in one place.",
    points: ["Applications from artist profiles", "Panel review and staged results", "Delivery, payments and follow-ups"],
    href: "#applications",
    cta: "Explore application management",
    note: "First round free, then $200 NZD per round",
  },
];

const WHAT_WE_DO: [string, string, string][] = [
  ["Understand", "Site, purpose, people", "The place, its purpose and the people who use it."],
  ["Develop", "Creative direction", "A creative direction, opportunities and a plan."],
  ["Discover", "On Patronage and beyond", "The right artists, from across Patronage and beyond."],
  ["Involve", "Where it adds value", "Staff, residents and communities where it adds value."],
  ["Deliver", "Appointment to installation", "The work, from artist appointment to installation and documentation."],
];

const THEMES: [string, string, string, boolean][] = [
  ["Entrance", "Place", "Local identity", false],
  ["Event space · commissioned", "Together", "Cooperation", true],
  ["Office · later", "Impact", "The bank’s wider contribution", false],
];

const BRIEF_TO_ARTWORK = [
  "Staff survey",
  "Nine artists invited",
  "Shortlist developed",
  "Staff feedback",
  "Artist selected",
  "Artwork produced",
];

const TERMS: [string, string][] = [
  ["Artists are paid directly", "Fees go straight to the artist."],
  ["Transparent fees", "Fees and expectations are agreed from the outset."],
  ["Copyright stays with the artist", "Subject to agreed licensing and usage rights."],
  ["Documented", "The work and its process are recorded."],
];

const PLACES: [string, string, string][] = [
  ["Open call · Bridge Housing", "Peake Mews, Cambridge", "An open call for an artist to transform an 11 m² utility box at an affordable housing development."],
  ["Creative opportunities overview", "Retirement villages, Waikato and Auckland", "Six creative opportunities at each village, identified through masterplans and site visits, alongside programmes for residents."],
  ["Creative opportunities overview", "A vertical village, Waitematā", "Opportunities shaped around ground, human and sky, with cultural work developed through a relationship with mana whenua."],
];

const WHERE: [string, string, string][] = [
  ["Developments and masterplans", "/partners/art-strategy", "Artistic direction integrated into the life of a development."],
  ["Workplaces and hotels", "/partners/workplaces-and-hotels", "Art for shared spaces and the people who use them."],
  ["Retirement villages", "/partners/retirement-villages", "Artworks and programmes that bring residents in."],
  ["Public spaces and infrastructure", "/partners/utility-boxes", "Utility boxes, hoardings, streets and civic spaces."],
  ["Vacant spaces", "/partners/vacant-shopfronts", "Temporary creative uses for empty shopfronts."],
  ["Councils and communities", "/partners/councils", "Programmes shaped around local identity."],
];

export default async function PartnersPage() {
  const [{ user }, media, gallery] = await Promise.all([
    getServerUser(),
    getOpenCallAnimMedia(),
    getPartnersGallery(),
  ]);
  const pipelineHref = user ? "/partner/opportunities/new?type=pipeline" : "/auth/signup?intent=partner";

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "ProfessionalService",
            name: "Patronage",
            url: `${SITE}/partners`,
            description: DESCRIPTION,
            areaServed: { "@type": "Country", name: "New Zealand" },
            serviceType: ["Public art consultancy", "Art commissioning", "Creative strategy", "Application management"],
          },
          breadcrumbSchema([
            ["Home", "/"],
            ["Partners", "/partners"],
          ]),
        ]}
      />

      <div>
        {/* ══ HERO ══ */}
        <section>
          <div className={`${WRAP} pb-14 pt-16 lg:pb-20 lg:pt-24`}>
            <p className="t-section-label mb-6">For organisations</p>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
              <h1 className="t-display max-w-[760px] text-[44px] sm:text-[64px]">What should art do here?</h1>
              <div>
                <p className="text-[19px] leading-[1.5] tracking-[-0.01em] text-foreground">
                  Art can give a place its identity, bring people together and change how people
                  experience the spaces around them.
                </p>
                <p className="t-body mt-4 text-[color:var(--fg-muted)]">
                  Patronage helps organisations work with artists, whether they&rsquo;re commissioning
                  art or creating opportunities for artists.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ══ THE TWO THINGS WE DO ══ */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} py-10 lg:py-14`}>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              {PATHS.map((p) => (
                <a key={p.href} href={p.href} className="group flex flex-col bg-white p-6 transition-shadow hover:shadow-md sm:p-10">
                  <span className="text-xs text-[color:var(--fg-subtle)]">{p.n}</span>
                  <h2 className="t-display mt-6 text-[32px] sm:text-[40px]">{p.title}</h2>
                  <p className="t-body mt-3 max-w-[480px] text-[color:var(--fg-muted)]">{p.body}</p>
                  <ul className="mt-6 border-t border-border">
                    {p.points.map((pt) => (
                      <li key={pt} className="border-b border-border py-2.5 text-[14px]">
                        {pt}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-8">
                    <span className="text-[14px] font-medium underline decoration-[color:var(--fg-subtle)] underline-offset-4 group-hover:decoration-foreground">
                      {p.cta} <span aria-hidden>↓</span>
                    </span>
                    <span className="text-[12px] text-[color:var(--fg-subtle)]">{p.note}</span>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Both paths stay in reach while scrolling. */}
        <nav
          aria-label="On this page"
          className="sticky top-[52px] z-30 border-b border-border bg-background/95 backdrop-blur-lg sm:top-[60px]"
        >
          <div className={`${WRAP} flex h-11 items-stretch gap-6 sm:h-[52px]`}>
            <a href="#commission" className="flex items-center gap-2 text-[14px] font-medium hover:underline">
              <span className="text-xs font-normal text-[color:var(--fg-subtle)]">01</span> Commission art
            </a>
            <a href="#applications" className="flex items-center gap-2 text-[14px] font-medium hover:underline">
              <span className="text-xs font-normal text-[color:var(--fg-subtle)]">02</span> Application management
            </a>
            <a href="#contact" className="ml-auto hidden items-center text-[14px] text-[color:var(--fg-muted)] hover:underline sm:flex">
              Talk to us
            </a>
          </div>
        </nav>

        {/* ══════════ 01 COMMISSION ART ══════════ */}
        <section id="commission" className={ANCHOR}>
          <LegacyAnchors ids={["what-we-do", "work-with-us", "activations", "strategy"]} />
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead
              label="01 · Commission art"
              title="More than an artwork."
              sub="Every place has its own character, people and possibilities. We help organisations find the right artistic response, from a single artwork to a wider programme."
            />
            <ol className="mt-12 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {WHAT_WE_DO.map(([t, k, b], i) => (
                <li key={t} className="flex flex-col bg-feed-bg p-6">
                  <span className="text-xs text-[color:var(--fg-subtle)]">{String(i + 1).padStart(2, "0")}</span>
                  <h3 className="t-heading mt-8">{t}</h3>
                  <p className="mt-1 text-[12px] text-[color:var(--fg-subtle)]">{k}</p>
                  <p className="t-body-sm mt-3">{b}</p>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href="#contact" className={BTN_PRIMARY}>
                Talk to us <span aria-hidden>→</span>
              </a>
              <Link href="/partners/commissioning" className={TEXT_LINK}>
                How commissioning works
              </Link>
            </div>
          </div>
        </section>

        {/* Case study — placeholders filled once the work is installed */}
        {SHOW_CASE_STUDY && (
        <section id="rabobank" className={`${ANCHOR} bg-[#1E3D3B] text-[#C9D8D6]`}>
          <div className={`${WRAP} py-20 lg:py-28`}>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
              <div>
                <p className="text-xs uppercase tracking-[0.12em] text-[#8FB0AD]">Case study · {CASE_CLIENT}</p>
                <h2 className="t-display mt-4 max-w-[680px] text-[32px] text-white sm:text-[44px]">
                  Art about cooperation, made for a place built around it.
                </h2>
              </div>
              <p className="text-[17px] leading-[1.6]">
                How can a bank&rsquo;s artwork reflect the relationships and communities at the heart of
                its business? We began by working with the branch to understand what the space should
                communicate.
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
              {/* Placeholder until the installed work is photographed */}
              <figure>
                <div className="flex aspect-[3/2] items-center justify-center border border-dashed border-[#3A5F5C] bg-[#244744] text-[13px] text-[#8FB0AD]">
                  The work in the event space
                </div>
                <figcaption className="mt-3 text-[13px] text-[#8FB0AD]">Artist, title and medium to follow.</figcaption>
              </figure>
              <div>
                <p className="mb-4 text-xs uppercase tracking-[0.12em] text-[#8FB0AD]">Three themes shaped the direction</p>
                <div className="grid grid-cols-1 gap-px bg-[#3A5F5C]">
                  {THEMES.map(([where, name, body, on]) => (
                    <div key={name} className={on ? "bg-[#F5F2EC] p-5 text-foreground" : "bg-[#1E3D3B] p-5"}>
                      <p className={`text-[12px] ${on ? "text-[color:var(--fg-muted)]" : "text-[#8FB0AD]"}`}>{where}</p>
                      <p className={`mt-3 text-[20px] font-semibold uppercase tracking-[0.04em] ${on ? "" : "text-white"}`}>{name}</p>
                      <p className="text-[14px]">{body}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-5 text-[15px] leading-[1.6]">
                  The first commission focused on Together: an original artwork for the branch&rsquo;s
                  event space.
                </p>
              </div>
            </div>

            <p className="mt-16 text-xs uppercase tracking-[0.12em] text-[#8FB0AD]">From brief to artwork</p>
            <ol className="mt-4 grid grid-cols-2 border-t border-[#3A5F5C] sm:grid-cols-3 lg:grid-cols-6">
              {BRIEF_TO_ARTWORK.map((s, i) => (
                <li key={s} className="border-b border-[#3A5F5C] py-4 pr-4 lg:border-b-0">
                  <span className="text-xs text-[#8FB0AD]">{String(i + 1).padStart(2, "0")}</span>
                  <p className="mt-2 text-[15px] text-white">{s}</p>
                </li>
              ))}
            </ol>

            <div className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
              <p className="text-[19px] leading-[1.55] text-white">
                The result was a locally commissioned artwork shaped by the people who would live and
                work alongside it.
              </p>
              <p className="text-[14px] leading-[1.6]">
                The artist was paid directly and retains copyright, subject to the agreed licence.
              </p>
            </div>
          </div>
        </section>
        )}

        {/* Finding the right artist */}
        <section id="artists" className={ANCHOR}>
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead
              label="Finding the right artist"
              title="The right artist isn’t necessarily the one already on the platform."
              sub="We look across disciplines, locations and stages of artists’ careers to find the right fit for each project."
            />
            <div className="mt-12 grid grid-cols-1 gap-px border border-border bg-border lg:grid-cols-3">
              <div className="flex flex-col bg-background p-6 sm:p-8">
                <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">Patronage artists</p>
                <p className="t-body-sm mt-3">Discover artists and their work through the platform.</p>
                {gallery.length >= 6 && (
                  <div className="mt-6 grid grid-cols-6 gap-1">
                    {gallery.slice(0, 6).map((w) => (
                      <Link key={w.username} href={`/${w.username}`} className="block aspect-square overflow-hidden bg-feed-bg" title={w.artist}>
                        <img src={w.src} alt={`${w.title} by ${w.artist}`} loading="lazy" className="h-full w-full object-cover" />
                      </Link>
                    ))}
                  </div>
                )}
                <Link href="/artists" className={`${TEXT_LINK} mt-auto self-start pt-4`}>
                  Browse artists
                </Link>
              </div>
              <div className="bg-background p-6 sm:p-8">
                <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">Independent research</p>
                <p className="t-body-sm mt-3">We identify and approach artists beyond the platform.</p>
              </div>
              <div className="bg-background p-6 sm:p-8">
                <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">Open calls</p>
                <p className="t-body-sm mt-3">Invite applications from a wider pool when the project calls for it.</p>
              </div>
            </div>
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 sm:gap-x-12 lg:grid-cols-4">
              {TERMS.map(([t, b]) => (
                <div key={t} className="border-t border-foreground py-4">
                  <p className="text-[15px] font-medium tracking-[-0.01em]">{t}</p>
                  <p className="t-body-sm mt-1 text-[color:var(--fg-muted)]">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Projects + where art goes */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Projects" title="Different places. Different possibilities." />
            <div className="mt-12 grid grid-cols-1 gap-2 lg:grid-cols-3">
              {PLACES.map(([k, t, b]) => (
                <article key={t} className="flex flex-col bg-white p-6 sm:p-8">
                  <p className="text-[13px] font-medium text-[color:var(--fg-muted)]">{k}</p>
                  <h3 className="t-heading mt-4">{t}</h3>
                  <p className="t-body-sm mt-2">{b}</p>
                </article>
              ))}
            </div>

            <p className="t-section-label mb-4 mt-20">Where could art make a difference?</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {WHERE.map(([t, href, b]) => (
                <Link key={href} href={href} className="flex items-start justify-between gap-4 bg-white p-5 transition-opacity hover:opacity-75">
                  <span>
                    <span className="t-heading block">{t}</span>
                    <span className="t-body-sm mt-1 block text-[color:var(--fg-muted)]">{b}</span>
                  </span>
                  <span aria-hidden className="text-[color:var(--fg-subtle)]">→</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════ 02 APPLICATION MANAGEMENT ══════════ */}
        <section id="applications" className={ANCHOR}>
          <LegacyAnchors ids={["open-calls", "pipeline", "tiers", "pricing", "platform"]} />
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead
              label="02 · Application management"
              title="A form serves whoever runs the call. Patronage serves both sides of it."
              sub="For grants, residencies, commissions and other open calls. Artists apply using their existing profile, CV and work. Organisers receive consistent applications, manage reviewers and communicate results. Artists keep their record, ready to use again."
            />
            <div className="mt-12">
              <OpenCallAnimation media={media} />
            </div>
            <BothSidesLists />
            <h3 className="t-display mt-20 text-[26px] sm:text-[32px]">Why Patronage?</h3>
            <ComparisonAndPricing pipelineHref={pipelineHref} />
            <Link href="/partners/application-management" className={`${TEXT_LINK} mt-8`}>
              More on application management <span aria-hidden>→</span>
            </Link>
          </div>
        </section>

        {/* ══ CONTACT ══ */}
        <section id="contact" className={`${ANCHOR} bg-feed-bg`}>
          <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-12 px-6 py-20 sm:px-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] lg:gap-20 lg:py-28">
            <div>
              <p className="t-section-label mb-3">Talk to us</p>
              <h2 className="t-display max-w-[560px] text-[36px] sm:text-[44px]">Have a place or project in mind?</h2>
              <p className="t-body mt-4 max-w-[520px] text-[color:var(--fg-muted)]">
                You don&rsquo;t need a finished brief or a confirmed artwork to start a conversation. Tell
                us about the place, the people or the opportunity. We&rsquo;ll help you work out what
                might be possible.
              </p>
              <p className="mt-8 text-[15px]">
                <Link href="/blakeaitken" className="font-medium hover:underline">
                  Blake Aitken
                </Link>{" "}
                · Artist and founder of Patronage
              </p>
              <p className="text-[14px] text-[color:var(--fg-muted)]">Based in Aotearoa</p>
              <Link href={pipelineHref} className={`${BTN_OUTLINE} mt-8`}>
                Or set up an opportunity yourself <span aria-hidden>→</span>
              </Link>
            </div>
            <div className="bg-white p-6 sm:p-8">
              <PartnerContactForm />
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
