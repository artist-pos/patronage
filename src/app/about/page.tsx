import Link from "next/link";
import type { Metadata } from "next";

const SITE = "https://patronage.nz";

export const metadata: Metadata = {
  title: { absolute: "About Patronage | Arts grants, residencies and open calls NZ" },
  description:
    "Patronage lists grants, residencies, commissions and open calls for artists in Aotearoa New Zealand and Australia, and helps arts organisations run and record their rounds.",
  alternates: { canonical: "/about" },
};

const LOOP = [
  "An organisation creates an opportunity.",
  "Artists apply.",
  "The work gets made.",
  "The artist’s profile and application record make the next opportunity easier.",
];

const aboutSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "AboutPage",
      "@id": `${SITE}/about#page`,
      url: `${SITE}/about`,
      name: "About Patronage",
      isPartOf: { "@id": `${SITE}/#website` },
      about: { "@id": `${SITE}/#organization` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE}/#organization`,
      founder: { "@id": `${SITE}/#founder` },
      areaServed: ["New Zealand", "Australia"],
      sameAs: ["https://www.instagram.com/patronage.nz/"],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "blake@patronage.nz",
        telephone: "+64 27 536 4850",
        areaServed: ["NZ", "AU"],
        availableLanguage: "English",
      },
    },
    {
      "@type": "Person",
      "@id": `${SITE}/#founder`,
      name: "Blake Aitken",
      jobTitle: "Architectural designer, artist and founder of Patronage",
      url: `${SITE}/blakeaitken`,
      sameAs: ["https://blakeaitken.com"],
      worksFor: { "@id": `${SITE}/#organization` },
    },
  ],
};

const link =
  "underline decoration-[color:var(--fg-subtle)] underline-offset-4 hover:decoration-foreground";

const CONE_IMG =
  "https://vftehndhobjecumphupx.supabase.co/storage/v1/object/public/portfolio/76ece3a7-9119-4d5f-a04c-6d933599b245/work-images/d0940d40-4a41-46ab-b94c-9147c208243f/1777725218428.webp";

const secondary =
  "inline-flex h-10 items-center border border-foreground bg-white px-4 text-[14px] transition-colors hover:bg-foreground hover:text-white";

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-[1240px] px-6 pb-[120px] pt-14 sm:px-12 lg:pt-[88px]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutSchema) }}
      />

      <p className="text-[11px] uppercase leading-[14px] tracking-[0.14em] text-[color:var(--fg-subtle)]">About</p>
      <h1 className="mt-[18px] text-[40px] font-normal leading-[44px] tracking-[-0.02em]">About Patronage</h1>
      <p className="mt-7 max-w-[860px] text-[20px] leading-[30px] tracking-[-0.01em] sm:text-[24px] sm:leading-[34px]">
        Patronage is a free place for artists in Aotearoa New Zealand and Australia to find
        grants, residencies, commissions and open calls, and to keep one portfolio and CV that
        works for every application. Arts organisations use it to post opportunities, take
        applications and keep a record of each round.
      </p>

      <section className="mt-20 grid grid-cols-1 gap-6 border-t border-foreground pt-5 md:mt-28 md:grid-cols-[340px_minmax(0,1fr)] md:gap-16">
        <h2 className="text-[28px] font-normal leading-[34px] tracking-[-0.01em]">Why Patronage exists</h2>
        <div className="max-w-[680px] space-y-[18px] text-[17px] leading-[28px] text-[color:var(--ink2)] sm:text-[18px] sm:leading-[29px]">
          <p className="text-[22px] leading-[32px] tracking-[-0.01em] text-foreground sm:text-[26px] sm:leading-[36px]">
            Artists don&rsquo;t need another place to upload their work and wait for someone to
            buy it. They need more reasons for the work to be made.
          </p>
          <p>
            I started Patronage because I kept running into the same problem as an artist:
            finding opportunities to actually make work.
          </p>
          <p>
            I built a system to collect grants, residencies, commissions, exhibitions,
            competitions and other opportunities in one place. Then I realised the opportunity
            itself could become the reason artists build a profile. Instead of asking artists to
            join another marketplace and hope something happens, Patronage starts with the
            opportunity.
          </p>
        </div>
      </section>

      {/* The loop: four steps joined by arrows on desktop */}
      <ol className="mt-11 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {LOOP.map((line, i) => (
          <li
            key={line}
            className="relative border-t-2 border-foreground pb-[30px] pr-7 pt-[22px] lg:after:absolute lg:after:right-0 lg:after:top-[-7px] lg:after:h-3 lg:after:w-3 lg:after:rotate-45 lg:after:border-r-2 lg:after:border-t-2 lg:after:border-foreground lg:last:after:hidden"
          >
            <span className="text-[12px] tracking-[0.08em] text-[color:var(--fg-subtle)]">{String(i + 1).padStart(2, "0")}</span>
            <p className="mt-[22px] text-[20px] leading-[28px] tracking-[-0.01em] sm:text-[22px] sm:leading-[30px]">{line}</p>
          </li>
        ))}
      </ol>

      <section className="mt-20 grid grid-cols-1 border-t border-foreground md:mt-28 md:grid-cols-2">
        <div className="pb-2 pt-6 md:pr-12">
          <h2 className="mb-3.5 text-[28px] font-normal leading-[34px]">For artists</h2>
          <p className="max-w-[560px] text-[17px] leading-[27px] text-[color:var(--ink2)]">
            Build one profile and reuse it. Search{" "}
            <Link href="/opportunities/grants" className={link}>arts grants</Link>,{" "}
            <Link href="/opportunities/residencies" className={link}>residencies</Link> and{" "}
            <Link href="/opportunities/open-calls" className={link}>open calls</Link> from New
            Zealand, Australia and overseas, and apply with the details you already have.
          </p>
          <div className="mt-[22px] flex flex-wrap gap-2.5">
            <Link href="/opportunities" className="btn btn-primary h-10 px-4">Browse opportunities</Link>
            <Link href="/auth/signup?role=artist" className={secondary}>Join as an artist</Link>
          </div>
        </div>
        <div className="border-t border-border pb-2 pt-6 md:border-l md:border-t-0 md:pl-10">
          <h2 className="mb-3.5 text-[28px] font-normal leading-[34px]">For organisations</h2>
          <p className="max-w-[560px] text-[17px] leading-[27px] text-[color:var(--ink2)]">
            Post a commission, residency or open call. Artists apply through your own questions,
            you move them through your own stages, and nothing is sent to applicants until you
            say so. The record stays when the round ends.
          </p>
          <div className="mt-[22px] flex flex-wrap gap-2.5">
            <Link href="/partners" className={secondary}>List an opportunity</Link>
            <Link href="/artists" className={secondary}>Find artists in Aotearoa</Link>
          </div>
        </div>
      </section>

      <section className="mt-20 border-t border-foreground pt-5 md:mt-28">
        <h2 className="mb-7 text-[28px] font-normal leading-[34px]">Who runs it</h2>
        <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-14">
          <figure>
            <Link href="/blakeaitken/works/youve-walked-past-me-so-many-times-2025">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CONE_IMG} alt="Orange road cones spread across a wet, lit square at night" className="block w-full" />
            </Link>
            <figcaption className="mt-2.5 flex flex-wrap justify-between gap-3 text-[13px] leading-[19px] text-[color:var(--ink3)]">
              <span><i className="text-foreground">You&rsquo;ve Walked Past Me So Many Times</i>, 2025</span>
              <span>Te Komititanga Square, Tāmaki Makaurau</span>
            </figcaption>
          </figure>
          <div className="max-w-[680px] space-y-[18px] text-[17px] leading-[28px] text-[color:var(--ink2)] sm:text-[18px] sm:leading-[29px]">
            <p>
              Patronage is built and run independently by{" "}
              <a href="https://blakeaitken.com" target="_blank" rel="noopener noreferrer" className={link}>Blake Aitken</a>, an architectural
              designer, artist and founder of Patronage, in Aotearoa New Zealand. His{" "}
              <Link href="/blakeaitken" className={link}>Patronage profile</Link> is here too.
            </p>
            <p>
              Patronage began inside my own practice. In 2025 I placed 100 abandoned road cones in
              Te Komititanga Square in Tāmaki Makaurau Auckland, each with a QR code linking to
              patronage.nz. The work, <em>You&rsquo;ve Walked Past Me So Many Times</em>, drew 2,500
              QR conversions and coverage in Stuff and on The Breeze 93.4FM, and was included in
              The Spinoff&rsquo;s 2025 road cone retrospective.
            </p>
            <p className="!mb-0">Questions, ideas or a round you would like to run:</p>
            <div className="mt-[26px] flex flex-col border-t border-border">
              {[
                { href: "mailto:blake@patronage.nz", l: "blake@patronage.nz", r: "Email" },
                { href: "tel:+64275364850", l: "+64 27 536 4850", r: "Call" },
                { href: "https://www.instagram.com/patronage.nz/", l: "Instagram", r: "@patronage.nz ↗", ext: true },
              ].map((c) => (
                <a
                  key={c.href}
                  href={c.href}
                  {...(c.ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex justify-between border-b border-border py-[13px] text-[16px] text-foreground hover:bg-[color:var(--hover)]"
                >
                  {c.l}
                  <span className="text-[14px] text-[color:var(--ink3)]">{c.r}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
