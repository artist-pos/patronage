# Redesign: decisions

Every item marked **Awaiting decision** on the R11 boards of the design canvas, decided 12 December 2026. All of these are redesign-only: none is on the live site yet. Repeated marks are grouped (88 marks → 50 decisions).

**In** = build it. **Out** = don't. **Hold** = not now. **Unsure** = still open; see "Still to work out" at the bottom. Only In items get built.

Settled earlier, so not listed: Send with this application (approved), the "Closing in the next eight weeks" strip (removed), the Trending badge (removed), the Partners page (on hold until the Rabobank work is done).

---

## Site-wide

| # | Board | What it is | Decision |
|---|---|---|---|
| 1 | Nav | Organisation account switcher in the account menu | In |
| 2 | Nav | "Do this next" card in the organisation menu | In |
| 3 | Settings, Studio settings | Unsaved-changes bar with Discard | In |
| 4 | Studio settings | Marker on incomplete profile fields | In: red |
| 5 | Settings, Studio settings | Live "On your profile" / "On the artist directory" preview beside the form | In |
| 6 | Settings | Organisation and personal settings in one side list | In |
| 7 | Search | Result-type tabs: Everything · Pages · Opportunities · Organisations · Artists | In |

## Opportunities

| # | Board | What it is | Decision |
|---|---|---|---|
| 8 | Opportunity page | Key dates as a horizontal strip | In |
| 8a | Opportunities | **New:** approximate dollar value on offer beside "212 open · 9 close this week · 147 free to enter" | In (see note) |
| 9 | Opportunities hub | Country and region tabs | In |
| 10 | Opportunities hub | "Deadlines ahead" section | In |
| 11 | Join | "Closing soonest for you" list straight after sign-up | In |
| 12 | Landing, signed in | "Saved opportunities close this fortnight" prompt with readiness | In |
| 13 | Studio | Saved and applied opportunities in one table | In |
| 14 | Resources | "Open now" opportunities under each guide | In, but waits until the guides have real content |
| 15 | Region pages | Organisations in the region; "Open in {nearby region}"; organisation sign-up prompt | In |

## Artists and profiles

| # | Board | What it is | Decision |
|---|---|---|---|
| 16 | Profile, practices | Practice-led profile and the "Lead your profile with" setting | In |
| 17 | Profile, studio | Profile built from the artist's real threads and posts | In |
| 18 | Series | "One at a time / All ten" view switch | In |
| 19 | Public collection | Collection rooms (Living room, Prints…) | Out |
| 20 | Patron profile | "Previously collected" and "Supporting" sections | In |
| 21 | Share | Share preview card | In |

## Explore, threads and posting

| # | Board | What it is | Decision |
|---|---|---|---|
| 22 | Post an update | New posting flow and "Responses" setting | In |
| 23 | Note thread | Notes on project threads and Explore posts | In |
| 24 | Thread | "Link to a work" from a thread | In |
| 25 | Made / the life of a work | Sale record on the timeline; where the link shows; starting from a project | In, but closer to the studio thread and the full record (see "Still to work out") |
| 26 | Events | Post or add an event; calendar; saved events | In |
| 27 | Patron home | "From the artists you back" feed; events | In |
| 28 | Here Together space | Theme filters on the pinboard | Out for now |

## Gallery and money

| # | Board | What it is | Decision |
|---|---|---|---|
| 29 | Offer thread | Answer an offer from the message card | In |
| 30 | Offer thread | "Where it stands" panel | In |
| 31 | Earnings | Export CSV | In |
| 32 | Earnings | Show the resale royalty hold counting down over its 90 days | In (see note) |
| 33 | Earnings | Ledger by month with filter tabs; rows open to show buyer → fees → payout | In |
| 34 | Studio | Inventory table | In |
| 35 | Studio shows | Works numbered in the order picked | In |
| 36 | Studio shows | Pop-up storefront page | In |
| 37 | Studio shows | Printable wall labels with QR code | In |
| 38 | Studio settings | Provenance certificate previewed with your own work | In |
| 39 | Purchase success | "The record" ledger after a purchase | In |
| 40 | Boards | Notes on saved boards | In |

## Organisations

| # | Board | What it is | Decision |
|---|---|---|---|
| 41 | Organisation dashboard | "The life of the call" timeline and "Dates you've promised" | In |
| 42 | Claim | Claimed organisation brings its listings with it | In |
| 43 | Listing builder | Paste what's written, check the drafted listing, send | Unsure: a better way to present it |
| 44 | Services | "Work with us" service pages | Hold with Partners |

## Landing and content pages

| # | Board | What it is | Decision |
|---|---|---|---|
| 45 | Landing | Feature a work on the home page; artists carousel; Here Together on the home page; Gallery block led by the artist | In. As admin, Here Together can be taken off the home page when it's no longer needed |
| 46 | About | Live figures and the "and round again" loop diagram | In |
| 47 | Blog | Category tabs | In |
| 48 | Legal | Contents list down the side | In |
| 49 | Sign in | Password reset flow (not on the live site today) | In |
| 50 | Sign in | "See the work" panel beside sign-in and confirmation screens | In |

---

## Notes for the build

- **8a, dollar value on offer.** `opportunities.funding_amount` is filled on only 4 of the 80 open listings. The amounts mostly live in the free-text `funding_range` ("$5,000 – $25,000 AUD", "Up to $2,500,000 NZD…"). Taking the largest figure each listing names and converting it to NZD gives about **$3.9m** today. That total includes one $2.5m film fund; without it, about $1.4m. For the live figure we need a parsed `funding_max_nzd` number per listing: a migration, plus the scraper filling it at extraction. Show it as "≈ $3.9m on offer". The board uses this figure.
- **32, royalty hold.** This isn't a policy question after all. The 90-day hold already exists on the live site (`royalty_holds`, `ROYALTY_HOLD_DAYS` in `src/lib/commerce-fee.ts`). The decision was only about showing the countdown on Earnings.
- **45, Here Together.** Add an admin control to remove it from the home page and bring it back.
- **Footer line.** Changed on the Landing boards from "Made in Kirikiriroa Hamilton for artists in Aotearoa and Australia." to "Create anyway."

## Still to work out

These are neither In nor Out yet.

- **25, the life of a work.** In, but it should sit closer to the studio thread and the full record than to a separate timeline. Work out how the Made board, the project thread and the work's record become one thing.
- **43, the listing builder.** There's a better way to present paste-and-draft than the current board. Rethink it before building.
