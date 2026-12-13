import Link from "next/link";
import type { Metadata } from "next";
import { OpenCallAnimation } from "@/components/partners/OpenCallAnimation";
import {
  BTN_PRIMARY,
  TEXT_LINK,
  WRAP,
  JsonLd,
  Crumb,
  SectionHead,
  BothSidesLists,
  ComparisonAndPricing,
  FaqSection,
} from "@/components/partners/PartnerSections";
import { faqSchema, breadcrumbSchema, SITE, type FaqKey } from "@/lib/partners-content";
import { getOpenCallAnimMedia } from "@/lib/open-call-anim-media";
import { getServerUser } from "@/lib/supabase/get-server-user";

const TITLE = "Application Management System for the Arts | Patronage";
const DESCRIPTION =
  "Manage art prizes, residencies, grants and commissions with Patronage. Artist profiles, applications, blind review, payments and reporting. First round free, then $200 NZD.";
const URL = `${SITE}/partners/application-management`;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL },
};

const FAQ_KEYS: FaqKey[] = ["best", "alt", "reviewers", "list"];

const MADE_FOR: [string, string][] = [
  ["Art prizes and awards", "Entries, judging panels and finalists."],
  ["Residencies", "Applications, selection and the residency itself."],
  ["Commissions and public art", "Briefs, selection, deliverables and progress."],
  ["Grants and funds", "Weighted criteria, recusals, decisions recorded."],
  ["Exhibitions and festivals", "Calls for work, selection and results."],
  ["Art societies and councils", "Recurring rounds without rebuilding the form."],
];

export default async function OpenCallSoftwarePage() {
  const [{ user }, media] = await Promise.all([getServerUser(), getOpenCallAnimMedia()]);
  const pipelineHref = user ? "/partner/opportunities/new?type=pipeline" : "/auth/signup?intent=partner";

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "Patronage application management",
            url: URL,
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            description: DESCRIPTION,
            offers: [
              { "@type": "Offer", name: "First round", price: "0", priceCurrency: "NZD" },
              { "@type": "Offer", name: "Each subsequent round", price: "200", priceCurrency: "NZD" },
            ],
          },
          faqSchema(FAQ_KEYS),
          breadcrumbSchema([
            ["Home", "/"],
            ["Partners", "/partners"],
            ["Application management", "/partners/application-management"],
          ]),
        ]}
      />

      <div>
        {/* HERO */}
        <section>
          <div className={`${WRAP} pb-16 pt-16 lg:pt-24`}>
            <Crumb label="Application management" />
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
              <h1 className="t-display max-w-[760px] text-[40px] sm:text-[60px]">Application management, made for the arts.</h1>
              <div>
                <p className="text-[19px] leading-[1.5] tracking-[-0.01em] text-foreground">
                  A form serves whoever runs the call. Patronage serves both sides of it.
                </p>
                <p className="t-body mt-3 text-[color:var(--fg-muted)]">
                  Artists apply with their existing profile, CV and work. Organisers receive consistent
                  applications, manage their panels and communicate results. Everything artists
                  contribute stays with them, building a professional record they can use again.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <Link href={pipelineHref} className={BTN_PRIMARY}>
                    Set up an opportunity <span aria-hidden>→</span>
                  </Link>
                  <span className="text-[14px] text-[color:var(--fg-muted)]">First round free, then $200 NZD per round</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ANIMATION */}
        <section>
          <div className={`${WRAP} pb-20 lg:pb-28`}>
            <h2 className="t-heading">One round, from the listing to the report.</h2>
            <div className="mt-4">
              <OpenCallAnimation media={media} />
            </div>
          </div>
        </section>

        {/* BOTH SIDES */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Artists and organisers" title="Better applications start with a better experience for artists." />
            <BothSidesLists />
          </div>
        </section>

        {/* MADE FOR */}
        <section>
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Made for" title="Any opportunity artists apply for." />
            <div className="mt-12 grid grid-cols-1 gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
              {MADE_FOR.map(([t, b]) => (
                <div key={t} className="border-t border-border py-5">
                  <h3 className="t-heading">{t}</h3>
                  <p className="t-body-sm mt-1 text-[color:var(--fg-muted)]">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* WHY + PRICING */}
        <section id="pricing" className="scroll-mt-16 border-t border-border">
          <div className={`${WRAP} py-20 lg:py-28`}>
            <SectionHead label="Pricing" title="Why Patronage?" />
            <ComparisonAndPricing pipelineHref={pipelineHref} />
          </div>
        </section>

        <div className="border-t border-border">
          <FaqSection keys={FAQ_KEYS} />
        </div>

        {/* CTA */}
        <section className="bg-feed-bg">
          <div className={`${WRAP} flex flex-col gap-8 py-20 lg:flex-row lg:items-center lg:justify-between lg:py-28`}>
            <h2 className="t-display max-w-[720px] text-[32px] sm:text-[44px]">
              Your next round on Patronage. The first one is free.
            </h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link href={pipelineHref} className={BTN_PRIMARY}>
                Set up an opportunity <span aria-hidden>→</span>
              </Link>
              <a href="/partners#contact" className={TEXT_LINK}>
                Or talk to Blake
              </a>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
