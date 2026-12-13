// Shared copy for the Partners pages. Source of truth: docs/partners-pages-copy.md.
// FAQ answers appear visibly and in each page's FAQPage schema, word for word.

export const SITE = "https://patronage.nz";

export const FAQ = {
  consultant: {
    q: "What does a public art consultant do?",
    a: "A public art consultant develops an artistic direction for a place, identifies opportunities for creative work, researches and selects artists, and manages commissions through to installation. This can include community engagement, production and documentation.",
  },
  owns: {
    q: "Who owns a commissioned artwork?",
    a: "Ownership and copyright are separate. Ownership of the physical artwork can transfer to the commissioner, while copyright and moral rights generally remain with the artist. Licensing and usage rights are agreed as part of the commission.",
  },
  cost: {
    q: "How much does art commissioning cost?",
    a: "Costs depend on the scale and complexity of the project. Patronage quotes a fixed planning and creative strategy fee up front, with a separate commission management fee and the artist's fee and production costs budgeted independently.",
  },
  best: {
    q: "What's the best software for an arts open call?",
    a: "Patronage provides application management designed around both artists and organisers, including artist profiles, applications, panel review, results and post-selection management. The first round is free, with subsequent rounds costing $200 NZD.",
  },
  alt: {
    q: "Is there an alternative to Submittable or Jotform in New Zealand?",
    a: "Yes. Patronage is an alternative designed specifically for arts opportunities, with persistent artist profiles, application management and artist-facing features. Pricing is per round rather than an ongoing subscription.",
  },
  reviewers: {
    q: "Do reviewers need an account?",
    a: "No. Reviewers can access their assigned applications through private links without creating an account.",
  },
  list: {
    q: "Can we list an opportunity for free?",
    a: "Yes. Opportunities can be listed on Patronage for free, subject to review. Listings are generally reviewed within two business days.",
  },
  beyond: {
    q: "Can Patronage find artists who aren't on the platform?",
    a: "Yes. We research and invite artists based on the requirements of each commission. The right artist takes priority over whether they already have a Patronage profile.",
  },
  early: {
    q: "Can Patronage manage a project from the beginning?",
    a: "Yes. We can work from an early idea or masterplan, developing the artistic direction, identifying opportunities and managing the process through to delivery.",
  },
} as const;

export type FaqKey = keyof typeof FAQ;

export function faqSchema(keys: FaqKey[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: keys.map((k) => ({
      "@type": "Question",
      name: FAQ[k].q,
      acceptedAnswer: { "@type": "Answer", text: FAQ[k].a },
    })),
  };
}

export function breadcrumbSchema(trail: [string, string][]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: `${SITE}${path}`,
    })),
  };
}

export const FOR_ARTISTS: [string, string][] = [
  ["Apply from what you already have", "Your profile, CV and selected works come with you. No need to start from scratch every time."],
  ["Build your professional record", "Upload your CV once. Your exhibitions and press can populate your profile, making it easier to keep your history current."],
  ["Pick up where you left off", "Applications save as drafts, so you can return and finish when you're ready."],
  ["Know where you stand", "See the status of your applications as they progress."],
  ["Get feedback", "Organisers can provide feedback on applications, and you can respond."],
  ["Manage your commissions", "Upload deliverables, request payment and track when it's paid. GST is accounted for in the payment workflow."],
  ["Keep your work on the record", "Progress updates and completed commissions contribute to your ongoing professional history."],
];

export const FOR_ORGANISERS: [string, string][] = [
  ["Applications worth comparing", "Receive applications in a consistent format, with artist profiles, CVs and selected works available alongside each submission."],
  ["Reach more artists", "Opportunities can be discovered through Patronage's listings, search and weekly email. Artists can apply using information they've already provided."],
  ["Bring your panel together", "Set weighted criteria, assign applications, enable blind review and manage reviewer recusals. Reviewers can access their assignments through private links without creating accounts."],
  ["Stay informed", "Receive one daily email summarising new applications."],
  ["Manage results together", "Stage decisions and release results once you've confirmed them."],
  ["Keep delivery in the same place", "Manage selected artists, deliverables, payment requests and progress updates after selection."],
  ["Follow up", "Six- and twelve-month follow-ups help you understand what happens after the opportunity."],
];

export const COMPARISON: [string, string, string][] = [
  ["Application", "Re-enter information", "Existing artist profile"],
  ["CV", "Separate upload", "Builds professional record"],
  ["Review", "Form responses", "Dedicated panel workflow"],
  ["Artist history", "Separate from applications", "Connected to profile"],
  ["After selection", "Separate processes", "Deliverables and payments"],
  ["Opportunity discovery", "Bring your own applicants", "Patronage listings and network"],
];

export const RUNNING_LINE =
  "Patronage helps organisations make more room for art, and helps artists make more from the opportunities that follow.";
