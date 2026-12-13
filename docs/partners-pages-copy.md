# Partners pages: copy and search setup

Source of truth for the Partners pages. Revised 2026-12-13 with the new messaging:

1. Sell the outcome before the process.
2. Art does more than occupy space. Participation, identity, connection, activation and cultural value are real propositions.
3. The artist network and the software support the work. They are not the headline.

Running line across the site: **Patronage helps organisations make more room for art, and helps artists make more from the opportunities that follow.**

Rules for every page:
- Main search phrase in the title tag, H1 and first paragraph.
- `FAQPage` JSON-LD only for questions that appear visibly on that page, word for word.
- Canonical URL, Open Graph image, `BreadcrumbList`, and an entry in `src/app/sitemap.ts`.
- NZ spelling in copy. Schema.org type names keep their own spelling (`Organization`).
- [Square brackets] are filled in once known. Sanderson Group and Generus Living stay unnamed until they agree.

---

## /partners

**Title:** Public Art & Art Commissioning NZ | Patronage
**Description:** Art commissioning, creative strategy and artist programmes for developments, workplaces, retirement villages and public spaces across Aotearoa. From the first idea to delivery.
**H1:** What should art do here?
**Lead:** Art can give a place its identity, bring people together and make everyday spaces worth engaging with. Patronage helps organisations realise that potential, from the first idea and artistic direction through to finding the right artists and delivering the work.

Whether you're planning a development, activating a workplace, engaging a community or commissioning a single artwork, we can help.

**JSON-LD:** `ProfessionalService`, `FAQPage`, `BreadcrumbList`

### What we do
The earlier we're involved, the more art can contribute. During masterplanning or design there is still room to shape how it belongs to the place.

1. **Understand the place.** We visit the site, read the masterplan and understand the people who use it. We identify where art can make a difference.
2. **Develop the direction.** We establish an artistic narrative, identifying opportunities, locations, principles, budgets and timelines.
3. **Find the right artists.** We research artists on Patronage and beyond, develop briefs and invite considered proposals. The selection is guided by the work, the place and the people it needs to serve.
4. **Bring people into it.** Where appropriate, we involve residents, staff and communities through consultation, workshops and collaborative programmes.
5. **Deliver and document.** We manage the commission through production and installation, documenting the process and the finished work.

### Rabobank Te Puke (the centrepiece)
**Rabobank Te Puke: Art about cooperation, made for a place built around it.**

A commission for a bank whose business is built on relationships, cooperation and the communities it serves.

Rather than beginning with an artwork, we began by considering what the space should communicate, who would use it and how local artists could contribute.

**The artistic direction.** We developed three themes for the workplace:
- **Place:** An expression of local identity for the entrance.
- **Together:** A work about cooperation for the event space.
- **Impact:** A consideration of the bank's wider contribution, intended for the office.

The initial commission focused on Together.

**How we worked**
- 23 October: Brief established and staff survey circulated.
- 24 October: Nine artists invited to respond.
- 2 November: Shortlist established.
- 6 November: Staff invited to provide feedback, informing the selection rather than determining it.
- November–December: Artist engaged and work produced, with fortnightly progress updates.
- [Date]: Installed in the event space.

**The result.** A commissioned artwork for the event space, developed through an artistic direction informed by the organisation and its people. Staff got to know local artists and had a say along the way, and the work was part of the branch's opening night.

Add before publication: photographs, artist name, staff participation figures, installation date, and an approved testimonial from Rabobank or the artist.

### Finding the right artist
**The right artist isn't necessarily the one already on the platform.**

Patronage connects organisations with artists across disciplines, locations and stages of their careers.
- **On Patronage:** More than 220 artists with profiles, CVs and examples of their work.
- **Researched and invited:** We look beyond existing networks to find artists who fit the brief.
- **Open call:** When a wider search is appropriate, we can invite applications from anyone.

### How we work
- Artists are paid directly.
- Fees and expectations are transparent.
- Copyright remains with the artist, subject to agreed licensing and ownership terms.
- The work and its process are documented.

### Then
More of the work (Peake Mews, plus the two overviews, unnamed), links to the service pages, a short application management section linking to its page, Questions, then Talk to Blake.

---

## /partners/application-management (new)

**Title:** Application Management System for the Arts | Patronage
**Description:** Manage art prizes, residencies, grants and commissions with Patronage. Artist profiles, applications, blind review, payments and reporting. First round free, then $200 NZD.
**H1:** Application management, made for the arts.
**Core line:** A form serves whoever runs the call. Patronage serves both sides of it.

Artists apply with their existing profile, CV and work. Organisers receive consistent applications, manage their panels and communicate results. Everything artists contribute stays with them, building a professional record they can use again.

**Better applications start with a better experience for artists.**

**JSON-LD:** `SoftwareApplication` (offers: 0 NZD first round, 200 NZD per round), `FAQPage`, `BreadcrumbList`

The animated round (Opportunity → Apply → Applications → Review → Notify → Deliver → Report, with Restart) sits under the hero.

### For artists
- **Apply from what you already have.** Your profile, CV and selected works come with you. No need to start from scratch every time.
- **Build your professional record.** Upload your CV once. Your exhibitions and press can populate your profile, making it easier to keep your history current.
- **Pick up where you left off.** Applications save as drafts, so you can return and finish when you're ready.
- **Know where you stand.** See the status of your applications as they progress.
- **Get feedback.** Organisers can provide feedback on applications, and you can respond.
- **Manage your commissions.** Upload deliverables, request payment and track when it's paid. GST is accounted for in the payment workflow.
- **Keep your work on the record.** Progress updates and completed commissions contribute to your ongoing professional history.

### For organisers
- **Applications worth comparing.** Receive applications in a consistent format, with artist profiles, CVs and selected works available alongside each submission.
- **Reach more artists.** Opportunities can be discovered through Patronage's listings, search and weekly email. Artists can apply using information they've already provided.
- **Bring your panel together.** Set weighted criteria, assign applications, enable blind review and manage reviewer recusals. Reviewers can access their assignments through private links without creating accounts.
- **Stay informed.** Receive one daily email summarising new applications.
- **Manage results together.** Stage decisions and release results once you've confirmed them.
- **Keep delivery in the same place.** Manage selected artists, deliverables, payment requests and progress updates after selection.
- **Follow up.** Six- and twelve-month follow-ups help you understand what happens after the opportunity.

### Pricing (make it prominent)
First round free. **$200 NZD** per subsequent round, plus card processing fee.
No annual subscription. No ongoing commitment. Pay when you run an opportunity.

### Why Patronage?
No named-competitor table. Compare approaches instead:

| | Generic forms | Patronage |
|---|---|---|
| Application | Re-enter information | Existing artist profile |
| CV | Separate upload | Builds professional record |
| Review | Form responses | Dedicated panel workflow |
| Artist history | Separate from applications | Connected to profile |
| After selection | Separate processes | Deliverables and payments |
| Opportunity discovery | Bring your own applicants | Patronage listings and network |

Submittable and Jotform searches are covered by the FAQ.

Feature evidence, all live in the code:
- **Profile reuse and CV parsing:** `ApplyForm.tsx`, `/api/parse-cv`
- **Drafts:** `saveDraft`
- **Live status:** `ApplicationsTab.tsx`
- **Feedback and replies:** `rejection_reason` plus the reply UI
- **Payment requests:** `invoice_requested_at` / `invoice_paid_at`
- **Progress updates:** `send-update-reminders`
- **Panel review:** `review-actions.ts`
- **Daily summary:** `send-application-summary`
- **Staged results:** `results-actions.ts`
- **Follow-ups:** `send-followups`

---

## /partners/commissioning (new)

**Title:** Art Commissioning & Management NZ | Patronage
**Description:** Commission art with Patronage. From creative strategy and artist research to selection, contracts, production and installation across New Zealand.
**H1:** Commission an artwork, from brief to installation.
**Lead:** A successful commission starts well before an artist is selected. It starts with understanding the place, the people who use it and what the work should contribute.

Patronage develops the artistic direction, finds the right artists and manages the commission through to completion. Whether you have a fully formed brief or simply an idea, we can help you realise it.

**JSON-LD:** `Service` (serviceType "Art commissioning", areaServed NZ), `FAQPage`, `BreadcrumbList`

### Our process
1. **Establish the direction.** We visit the site, understand the brief, research precedents and develop an artistic narrative. We identify potential locations, opportunities for participation, budgets and timelines.
2. **Research artists.** We look across Patronage and beyond to find artists whose practices, experience and approach suit the commission.
3. **Invite artists.** A considered group of artists are invited to respond, with an indicative fee, relevant past work and an outline of their approach.
4. **Involve your team.** Staff, residents or other stakeholders can review the artists and their work. Their responses inform the selection, without turning the process into a popularity vote.
5. **Make a recommendation.** We present our recommendation alongside artist fees, production requirements and associated costs, giving you a clear basis for the decision.
6. **Deliver the work.** We coordinate agreements, licensing, production, fabrication, framing, installation and communication between everyone involved.

### More than an artwork
A commission can be an opportunity to involve the people who will live, work or spend time around it.

Depending on the project, this might include:
- Artist-led workshops and classes.
- Resident or staff participation in the making process.
- Collaborative artworks.
- Temporary installations and exhibitions.
- A programme of work across multiple locations.
- Documentation and public artwork records.

The artwork becomes part of a wider experience of the place.

### Costs
- **Planning and creative strategy.** A fixed fee, quoted up front. Covers site analysis, artistic direction, research, opportunity mapping and the proposed commissioning programme.
- **Commission management.** A separate fee of up to 20% of the agreed artwork commissioning budget, on top of the artwork budget.
- **Artist fees.** Paid directly to the artist.
- **Production and installation.** Fabrication, materials, framing, transport and installation are budgeted separately and charged at cost.

---

## /partners/retirement-villages (new)

**Title:** Art for Retirement Villages NZ | Patronage
**Description:** Bring art into retirement villages through site-specific commissions, resident workshops and artist-led programmes. Develop meaningful creative experiences with Patronage.
**H1:** Art for retirement villages, made with the people who live there.
**Lead:** A retirement village is more than a collection of buildings. It's a community, with its own stories, relationships and identity.

Art can help bring that community to life. Patronage works with village operators, residents and artists to create artworks and programmes that give people opportunities to participate, connect and make something lasting.

**JSON-LD:** `Service`, `FAQPage`, `BreadcrumbList`

### Art for the place
Site-specific artworks for entrances, gardens, shared spaces and communal environments.

We work with each village to understand its character, identify opportunities and find artists whose practices belong in the setting.

### Art with the people
Artist-led workshops, collaborative commissions and creative programmes that invite residents to participate.

Residents can contribute to the making of an artwork, learn new skills or explore their own creative practices alongside professional artists.

### A lasting part of the community
The work doesn't need to end when the programme does.

Completed artworks can become part of the village's history, with documentation that records the artists, participants and stories behind them.

**Have a village in mind?** Let's explore what art could make possible.

---

## FAQs

Put each question on the page where it belongs, and in that page's `FAQPage` schema.

| Question | Page |
|---|---|
| What does a public art consultant do? | /partners |
| Who owns a commissioned artwork? | /partners, /partners/commissioning |
| How much does art commissioning cost? | /partners/commissioning |
| What's the best software for an arts open call? | /partners/application-management |
| Is there an alternative to Submittable or Jotform in New Zealand? | /partners/application-management |
| Do reviewers need an account? | /partners/application-management |
| Can we list an opportunity for free? | /partners, /list-an-opportunity |
| Can Patronage find artists who aren't on the platform? | /partners, /partners/commissioning |
| Can Patronage manage a project from the beginning? | /partners, /partners/commissioning |

**What does a public art consultant do?**
A public art consultant develops an artistic direction for a place, identifies opportunities for creative work, researches and selects artists, and manages commissions through to installation. This can include community engagement, production and documentation.

**Who owns a commissioned artwork?**
Ownership and copyright are separate. Ownership of the physical artwork can transfer to the commissioner, while copyright and moral rights generally remain with the artist. Licensing and usage rights are agreed as part of the commission.

**How much does art commissioning cost?**
Costs depend on the scale and complexity of the project. Patronage quotes a fixed planning and creative strategy fee up front, with a separate commission management fee and the artist's fee and production costs budgeted independently.

**What's the best software for an arts open call?**
Patronage provides application management designed around both artists and organisers, including artist profiles, applications, panel review, results and post-selection management. The first round is free, with subsequent rounds costing $200 NZD.

**Is there an alternative to Submittable or Jotform in New Zealand?**
Yes. Patronage is an alternative designed specifically for arts opportunities, with persistent artist profiles, application management and artist-facing features. Pricing is per round rather than an ongoing subscription.

**Do reviewers need an account?**
No. Reviewers can access their assigned applications through private links without creating an account.

**Can we list an opportunity for free?**
Yes. Opportunities can be listed on Patronage for free, subject to review. Listings are generally reviewed within two business days.

**Can Patronage find artists who aren't on the platform?**
Yes. We research and invite artists based on the requirements of each commission. The right artist takes priority over whether they already have a Patronage profile.

**Can Patronage manage a project from the beginning?**
Yes. We can work from an early idea or masterplan, developing the artistic direction, identifying opportunities and managing the process through to delivery.

---

## Later pages
- **/partners/art-strategy:** expand the existing page with the overview as the first deliverable and the Place / Together / Impact example.
- **/partners/work/rabobank-te-puke:** once installed and approved.
- **/partners/work/peake-mews:** once painted.
- **Listing page:** already lives at `/list-an-opportunity`. Keep that URL; don't add a second one.

---

## Before publishing

**Case study**
- [ ] Rabobank's approval to be named, and the artist's
- [ ] Approved photograph of the completed artwork
- [ ] Approved testimonial from Rabobank or the artist
- [ ] Staff survey numbers, installation date, project duration
- [ ] Ownership, copyright and licensing wording checked against the actual agreement

**Product**
- [ ] Every open-call feature checked against the live product
- [ ] Reviewer private links and blind review tested
- [ ] Payment and GST wording matches the workflow
- [ ] First round free and $200 pricing confirmed (the live pages say "plus card processing fee")

**Commercial**
- [ ] Planning fee and the up-to-20% commission management fee confirmed
- [ ] What the management fee includes, and what is charged at cost
- [ ] Sanderson and Generus unnamed until permission is given
- [ ] Any indicative timeline confirmed before it appears anywhere

**SEO and technical**
- [ ] Every page in `sitemap.ts`
- [ ] Unique metadata and canonical URLs
- [ ] `Organization`, `Service` and `SoftwareApplication` structured data
- [ ] `FAQPage` only where the same questions appear visibly
- [ ] Internal links between the partners, commissioning and software pages
- [ ] Enquiry submissions and open call sign-ups tracked in PostHog (already installed: `src/components/PostHogProvider.tsx`)
