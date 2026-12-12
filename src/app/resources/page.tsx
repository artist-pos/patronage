import type { Metadata } from "next";
import Link from "next/link";
import { isAdmin } from "@/lib/admin";
import { ResourcesToc } from "./ResourcesToc";

export const metadata: Metadata = {
  title: "Resources for Artists",
  description: "Guides, templates, and advice for New Zealand and Australian artists applying for grants, residencies, and arts funding opportunities.",
  alternates: { canonical: "https://patronage.nz/resources" },
  openGraph: {
    title: "Resources for Artists | Patronage",
    description: "Guides, templates, and advice for NZ and Australian artists applying for grants, residencies, and arts funding.",
    url: "https://patronage.nz/resources",
    type: "website",
  },
};

interface Section {
  title: string;
  content: string[];
}

const SECTIONS: Section[] = [
  {
    title: "How to write a grant application",
    content: [
      "Read the criteria carefully before you write a single word. Funders are clear about what they want. Most rejections come from applications that address the wrong questions, not poor writing.",
      "Open with the work itself, not your biography. What is the project? Why does it matter? Why now? Panels read hundreds of applications; they need to understand your project within the first paragraph.",
      "Be specific about outcomes. Vague aspirations ('to develop my practice') score poorly against concrete deliverables ('to produce 12 new paintings for a group exhibition opening in March'). Specificity signals that you've planned the project properly.",
      "Budget honestly. Funders are experienced and will notice if your budget is under-cooked or inflated. Include your own time as a line item (many artists forget this). Show that you understand what the work actually costs.",
      "Demonstrate track record without overselling. Link to documentation of past work. A short, relevant exhibition history or project list is more persuasive than a long one padded with minor credits.",
      "If the funder allows, get feedback on a declined application before reapplying. Most NZ and AU arts bodies offer this service, and it's consistently the most useful thing you can do.",
    ],
  },
  {
    title: "Building a project budget",
    content: [
      "Structure your budget in two columns: grant amount requested and total project cost. This shows funders you have other support or are contributing your own resources, which signals commitment.",
      "Key line items to include: artist fees (your own time and any collaborators'), materials, equipment hire, venue/space costs, documentation (photography, video), travel, accommodation, insurance, and contingency (typically 10%).",
      "Pay yourself. Creative NZ and Creative Australia both expect artist fees to be included. The NZ minimum recommended fee for a professional artist is $35–$45/hour. Using the NAVA Pay the Artist guidelines is good practice.",
      "Be clear about currency if your project involves international components. NZ and AU grant budgets should be in local currency; note conversions explicitly.",
      "A simple spreadsheet is fine. You don't need specialist software. Funders want clarity, not design.",
    ],
  },
  {
    title: "Writing an artist statement",
    content: [
      "An artist statement for a grant application is not the same as the statement on your website. It should speak to the specific project, not your practice in general.",
      "Avoid jargon. 'Interrogating the liminal space between materiality and affect' is less compelling than describing what you actually make and why. Write as if explaining to an intelligent non-specialist.",
      "Three paragraphs is usually enough: (1) what you make and the ideas behind it, (2) this specific project and why it's a logical next step, (3) what you hope it achieves and for whom.",
      "Have someone outside the arts read it. If they don't understand it, it needs revision.",
    ],
  },
  {
    title: "Understanding selection criteria",
    content: [
      "Most NZ and AU arts grants assess applications on: artistic merit, professional development potential, feasibility (can you actually deliver this?), and impact (who benefits?).",
      "Artistic merit is assessed differently by different panels. What's consistent: clear vision, evidence of skill, and work that takes a position rather than playing it safe.",
      "Feasibility is often the deciding factor for mid-tier grants. Panels have seen too many projects that were well-intentioned but didn't happen. A realistic timeline, confirmed venues or partners, and a track record of completing projects all help.",
      "Impact doesn't have to mean 'community outreach'. For many grants, 'impact' can mean contribution to the field, new international connections, or advancing your practice in a way that benefits the broader arts ecology.",
    ],
  },
  {
    title: "Key funding bodies in New Zealand",
    content: [
      "Creative New Zealand (CNZ): cnz.govt.nz. Primary public funder. Programs range from small Quick Response grants to multi-year Arts Practice Awards. Separate funding streams for Toi Māori and Pacific arts.",
      "Foundation North: foundationnorth.org.nz. Largest private arts funder in NZ. Covers Auckland and Northland. Arts & Culture grants run $5,000–$100,000+.",
      "Creative Communities Scheme: administered by local councils, funded by CNZ. Small grants for community-focused arts projects. Check with your local council for round dates.",
      "NZ On Air: nzonair.govt.nz. Funds music, digital, and broadcast content by New Zealand creators.",
      "NZ Film Commission: nzfilm.co.nz. Development, production, and post-production funding for New Zealand screen projects.",
      "Lottery Grants Board (Creative & Heritage): communitymatters.govt.nz. Funds a wide range of creative and heritage projects.",
    ],
  },
  {
    title: "Key funding bodies in Australia",
    content: [
      "Creative Australia: creative.gov.au. Federal arts funder (formerly Australia Council). Grants for artists across all disciplines, plus fellowships and international programs.",
      "Screen Australia: screenaustralia.gov.au. Development, production, and distribution funding for Australian screen content.",
      "State arts bodies: Arts NSW, Creative Victoria, Arts Queensland, Arts SA, DLGSC (WA), Arts NT, Arts Tasmania, ACT Arts Fund. Each runs parallel grant programs with their own timelines.",
      "Australia Business Arts Foundation (AbaF): abaf.com.au. Arts philanthropy, creative partnerships, and corporate engagement.",
      "Ian Potter Cultural Trust: ianpotter.org.au. International professional development grants for Australian artists.",
      "Sidney Myer Fund: sidneymyer.com.au. Arts and culture grants, with a focus on innovation and risk-taking.",
      "NAVA (National Association for the Visual Arts): visualarts.net.au. Advocacy, resources, and sector guidance for visual artists, including the NAVA Code of Practice.",
    ],
  },
];

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const HUBS = [
  { href: "/opportunities/grants/new-zealand", label: "NZ Grants" },
  { href: "/opportunities/grants/australia", label: "AU Grants" },
  { href: "/opportunities/residencies/new-zealand", label: "NZ Residencies" },
  { href: "/opportunities/residencies/australia", label: "AU Residencies" },
  { href: "/opportunities", label: "All opportunities" },
];

export default async function ResourcesPage() {
  const adminUser = await isAdmin();
  const toc = SECTIONS.map((s) => ({ id: slug(s.title), title: s.title }));

  return (
    <div className="relative">
      {!adminUser && (
        <div className="absolute inset-0 z-10 flex flex-col items-center gap-2 bg-[rgba(250,250,249,0.72)] pt-[120px] text-center backdrop-blur-[5px]">
          <p className="text-2xl tracking-[-0.02em]">Coming soon</p>
          <p className="max-w-[300px] text-sm leading-[21px] text-[color:var(--ink3)]">
            We&rsquo;re putting the finishing touches on our resources for artists.
          </p>
        </div>
      )}

      <div className="mx-auto grid max-w-[1344px] grid-cols-1 gap-8 px-4 pt-10 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-16 lg:px-12 lg:pt-11">
        <aside className="hidden pt-1.5 lg:block">
          <div className="sticky top-24">
            <ResourcesToc items={toc} />
          </div>
        </aside>

        <div>
          <h1 className="text-[36px] font-normal leading-[1.08] tracking-[-0.03em] sm:text-[48px]">Resources for Artists</h1>
          <p className="mt-3 max-w-[620px] text-[17px] leading-[26px] text-[#57534E]">
            Practical guides for applying for grants, residencies, and arts funding in New Zealand and Australia.
          </p>

          <div className="mt-[34px]">
            {SECTIONS.map((section) => (
              <section key={section.title} id={slug(section.title)} className="scroll-mt-24 border-t border-foreground pb-[34px] pt-[22px]">
                <h2 className="mb-4 text-[22px] font-normal leading-7 tracking-[-0.02em] sm:text-[26px] sm:leading-8">{section.title}</h2>
                <ol>
                  {section.content.map((para, i) => (
                    <li key={i} className="mb-3 grid max-w-[700px] grid-cols-[28px_minmax(0,1fr)] gap-2 text-[15px] leading-6 text-[color:var(--ink2)]">
                      <b className="font-normal tabular-nums text-foreground">{i + 1}.</b>
                      <span>{para}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>

          <div className="border-t border-[#E7E5E4] pb-16 pt-[26px]">
            <p className="mb-3.5 text-[15px] text-[#57534E]">Browse active opportunities for NZ and Australian artists.</p>
            <div className="flex flex-wrap gap-2">
              {HUBS.map((h) => (
                <Link
                  key={h.href}
                  href={h.href}
                  className="inline-flex h-9 items-center border border-foreground px-3.5 text-sm transition-colors hover:bg-foreground hover:text-background"
                >
                  {h.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}