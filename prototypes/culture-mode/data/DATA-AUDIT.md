# Public art registry: data audit, 20 December 2026

A read-only audit of the registry loaded by migrations 240 and 241 and `tools/load-public-art.mjs`. I read every row of `public_artworks` (8,199), `public_art_artists` (3,425), `public_artwork_artists` (7,124), `public_art_artist_matches` (755), `public_artwork_source_links` (18,071), `public_art_sources` (24) and `geo_areas` (1,120), using GET requests only. Nothing was written to the database and no source was contacted.

"Visible pages" means published works (`is_published`, which row-level security uses to decide what the public can read): 8,145 of 8,199. "Indexable" means `is_indexable and is_published` (2,930), the pages meant for search once `noindex` comes off.

Short codes are the `/a/<n>` numbers. "NZOA" is NZ Outdoor Art, "WTS" is Watch This Space.

## Fixes applied, 21 December 2026

The bulk-safe fixes below were applied with the user's go-ahead. Every row was backed up before it changed (`backup-before-fixes.json` and `backup-before-sync.json`, kept with the session notes outside the repo). Every changed address has a row in `public_artwork_redirects`: 945 in all; I spot-checked that old addresses forward to the new ones in a local dev server (Gibbs Farm, the Wellington "Editor" mural, Ōtara Pukeko). Area counts were refreshed.

| Fix | Rows changed |
|---|---|
| §2: 11 districts became pages with their own slugs (`auckland-region` "Auckland Region", `christchurch-city`, `gisborne-district`, `new-plymouth-district`, `masterton-district`, `timaru-district`, `ashburton-district`, `dunedin-city`, `whangarei-district`, `whakatane-district`, `waimate-district`); their works moved there | 791 works |
| §6: placeholder credits removed ("artist name", "Editor", "Various", "Unknown", "Multiple Artists"…) | 123 credits |
| §6: "Charles and Janine Williams" and three other split pairs rejoined; stray "Janine", "Janine - Kāhu 2015" and "Charles Williams" credits on those works removed | 58 works, 16 artist rows renamed |
| §1: one person credited twice on one work, fuller spelling kept | 61 works |
| §1: artist rows left with no credits deleted (their pending matches went with them) | 44 artists |
| Addresses that carried a placeholder artist re-slugged (`/wellington/untitled-mural-editor` → `/wellington/untitled-mural`, `/auckland/otara-pukeko-charles` → `/auckland-region/otara-pukeko-charles-and-janine-williams`) | 175 works |
| §4e: wrapping quotes removed from titles | 64 works |
| §4a: location codes ("Cross St6", "Ellerslie Main Hwy3") marked as stand-in titles, shown as "Mural on Cross Street" | 152 works |
| §4d: bare type words and "Untitled3" treated as no title | 12 works |
| §11: organisations given `kind = studio` or `collective`, `name_sort` fixed; a zero-width space removed from "Cinzah" | 9 artists |
| §9: "TBC", "various" and "Unknown" sizes cleared | 24 works |
| §7: `is_indexable` recomputed with the cleaner's rule (below) | 236 off, 9 back on |

Indexable works went from 2,930 to 2,703. Credits went from 7,124 to 6,878, and artists from 3,425 to 3,381.

**Re-imports keep the fixes.** `assign-places.mjs`, `clean-public-art.mjs`, `art-merge.mjs` and `load-public-art.mjs` now apply the same rules, and the regenerated `data/import/works.json` matches the database field for field (titles, display titles, sizes, credits, pages, `is_indexable`, artist slugs and names). The loader's dry run reports 0 problems. The new rules:

- District fallback slugs can't clash with a town page. Four district pages already published under their town's slug (Upper Hutt, Taupō, Kaikōura, Porirua) keep it.
- Placeholder credits are dropped; known split pairs are rejoined; one person's two spellings on one work collapse to one.
- Quoted titles are unquoted and treated as real titles.
- Street codes with a glued number or letter are stand-in titles.
- Placeholder sizes are cleared.
- Stacked points and unresolved "strong" or "probable" duplicate pairs stay out of search.
- Design studios, architects and companies get the right artist kind.

**After the fixes:**

| Check | Before | After |
|---|---|---|
| Works filed on the wrong town page (§2) | 791 | 0 |
| Works with a non-person credit (§6) | 239 | 58 |
| Location-code titles left as real titles (§4a) | 165 | 18 (underpasses, car parks: manual) |
| Quoted or stray-punctuation titles (§4e) | 71 | 7 |
| Unreadable sizes (§9) | 58 | 34 |
| Indexable works the audit would still keep out (§7) | 240 | 42 (in its duplicate list but not the cleaner's) |

**Auckland, decided 21 December 2026:** the Auckland page is the city's urban area (Long Bay to Papakura, Swanson to Howick), drawn as a polygon in `assign-places.mjs`, instead of a 12 km circle round the CBD. 672 works moved onto it (665 from Auckland Region, 6 from Hibiscus Coast, 1 from Ōkura), with redirects; 95 suburb areas were added under the city. Auckland Region keeps the 104 rural and island works (Waiheke, the Waitākere Ranges, Kumeū). Seven works the move gave a suburb turned out to have the suburb's name as a stand-in title ("Waiata Shores"), and were marked so. The emptied Ōkura and Ōrua Bay village pages were turned off. Backups: `backup-before-akl.json`, `backup-before-sync-2.json`, `backup-before-unpage.json`.

**Artists merged across districts, 21 December 2026:** a distinctive name (two or more words, six or more letters) is now one artist across the country, in the database and in `load-public-art.mjs`. 299 names that had 893 rows are now one row each: Paul Dibble had 12 rows and now has one, with 29 works. That repointed 1,138 credits and deleted 594 rows, so 3,381 artists became 2,787. The "same name, another district" matches went from 720 to 126. Artist rows have no public page yet, so no redirects were needed. Backup: `backup-before-artist-merge.json`.

The 55 one-word or very short names stay split by district, each with a pending match, because the same short name can be different people. Most are well-known street-art tags and almost certainly one artist each: Flox (7 rows), Swiftmantis (9), Koryu (7), Trustme (7), Berst (6), Dside (6), Haser (5), Techs (5), Cinzah, Dcypher, Deow, Siren, Yelz (4 each), Adnate, Phlegm, ROA and Millo. Others are ordinary words or initials (Marc, Spike, Mayo, Diva, Matrix, Mr. G, BMD, TMD, K S Lee, T Wei), and Dager and Dagar may be one person spelt two ways. A person should confirm these in the match queue.

**Still for a person:** everything under "Needs a person" at the end of this report. That covers the 58 remaining odd credits (initials such as "CH", descriptions such as "Tracy Underwood in collaboration with…", "(presumed)"), the artist match queue, duplicates, types, the Rotorua titles and the metre slips.

The sections below describe the data **as it was before these fixes**.

## Summary, ranked by visible pages affected

| # | Problem | Published works | Of them indexable | Fix | Bulk-safe? |
|---|---|---|---|---|---|
| 1 | The same artist split across several artist rows | 2,731 | 1,425 | Review queue, then merges | No: a person confirms |
| 2 | District-wide works filed on the main town's page (slug clash) | 788 | 332 | Loader + one-off move | **Yes** (before launch) |
| 3 | Type is `other` | 689 | 244 | Loader mapping + manual | Partly |
| 4 | Titles that are addresses, descriptions, placeholders, repeated, quoted or all capitals | 498 | 213 | Loader + one-off + manual | Partly |
| 5 | Likely duplicates not merged | 289 | 100 | Review list | No |
| 6 | Artist credits that aren't people or groups (incl. "Editor") | 239 | 75 | One-off SQL + loader | **Yes** for placeholders |
| 7 | `is_indexable` set where it shouldn't be | 240 | 240 | Recompute after 2–6 | **Yes**, once 4–6 are done |
| 8 | Type doesn't match materials or title | 73 | 40 | Manual | No |
| 9 | Size strings that can't be read | 57 | 51 | Manual (7 are a unit slip) | No |
| 10 | Works stacked on one exact point | 40 (+56 pairs) | 18 | Already `locality`; manual | No |
| 11 | Organisations recorded as `kind = person` | 39 | 12 | One-off SQL | **Yes** |
| 12 | Years taken from description text | 24 | 0 | Loader + manual | No |
| — | Coordinates outside NZ, at 0,0 or missing | 0 | 0 | — | — |
| — | Years outside 1840–2026, or `year_end` before `year_start` | 0 | 0 | — | — |

2,196 published works (27%) have at least one problem from rows 2–12. Row 1 is mostly a side effect of the loader's deliberate artist rule, so I've kept it out of that total.

**Fix before launch, because addresses are permanent.** Slugs are built from title plus first artist, and `SCHEMA.md` says published addresses never change. 172 slugs already carry a junk artist name (`/new-plymouth/woven-serpent-dance-artist-name`, `/wellington/untitled-mural-editor`, `/auckland/statue-of-moses-unknown`), and 769 Auckland-region works have addresses under `/auckland/`. While the pages are still `noindex`, these can be changed without leaving redirects. After launch, each change needs a `public_artwork_redirects` row.

---

## 1. The same artist split across several artist rows

**Count:** 2,731 published works (1,425 indexable). Three separate causes:

| Cause | Rows | Works |
|---|---|---|
| Same name, different district: the loader makes one artist per district (by design) | 355 names → 1,075 rows | most of the 2,731 |
| Spelling variants of one person | 14 groups, 38 rows | 381 credits |
| Case, punctuation or macron variants | 32 pairs | — |
| **The same person credited twice on one work** under two spellings | — | **61 works** |

Examples:

- Janine Williams is 13 artists: `janine-williams`, `janine-williams-christchurch`, `-hamilton`, `-new-plymouth`, `-whanganui`… (1241 *Maunga*, Auckland; 1520 *Mā Te Huruhuru Ka Rere Te Manu*, Christchurch; 2747 *Kārearea*, Whanganui). Paul Dibble, Sean Duffell and Guy Ngan are 11–12 rows each.
- Paul Walsh | Paul X. Walsh: 7 rows, 180 credits. 2561 *Moonlit Mud* (Rotorua), 4127 *Karangahake cliffs* and 4128 *Ruapehu Rooster* (Taupō District) credit both spellings.
- Wongi "Freak" Wilson | Wongi Wilson: 6 rows, 92 credits. 1773 *Mural on Welcome to New Regent Street*, 2239 *Hong Kong Phooey* (Christchurch) credit both.
- Kophie Hulsbosch | Kophie Hulsbosch (Meep One): 1709 *The Future Is Ours* credits both.
- Richard Baker | Richard "Pops" Baker | Richard 'Popsie' Baker | Richard ‘Popx’ Baker (1771 *The ocean is our hands* credits two of them).
- Case: Mica Still | MICA STILL, Nick Lowry | NICK LOWRY, Ralph Hōtere | Ralph Hotere, Michael Parekōwhai | Michael Parekowhai, Mr. G | Mr G, Cinzah | "​Cinzah" (a leading zero-width space, from Boon).

**What it looks like:** "More by this artist" on a work page only finds works under the same artist row, so a Christchurch Janine Williams page never shows her Auckland works. Double credits show one person twice.

**Likely cause:**
- The loader's `groups` key is `norm(name)|district` (`load-public-art.mjs` § Artists), on purpose. The 755 pending matches it created are all still `pending`.
- Variants: `clean-public-art.mjs` dedupes credits on `norm(name)`, which keeps nicknames, middle initials and bracketed aliases, so "Paul X. Walsh" and "Paul Walsh" both survive a merge. The variants come mainly from NZOA vs WTS vs council spellings.
- All-caps names come from WTS.

**Proposed fix:**
- *Loader (safe):* strip zero-width characters and normalise case before grouping. When a work is merged, dedupe its credits on a looser key that drops quoted nicknames, bracketed aliases and single-letter initials (it's the same work, so the risk is low).
- *One-off SQL (safe):* delete the second credit on the 61 double-credited works, keeping the longer `name_as_credited`.
- *Manual review:* `SCHEMA.md` says a shared name never merges artists on its own, and that should stay. But the 755 pending matches are a review queue that nobody is working. Sort it by total credits: the top 50 names cover most of the 2,731 works, and someone who knows NZ public art can confirm them in an afternoon. Spelling-variant groups get added to the same queue as new `public_art_artist_matches` rows (`reason: 'Spelling variant'`).

## 2. District-wide works filed on the main town's page

**Count:** 788 published works (332 indexable) sit on a town page while their own area is the district above it.

| Page | Works |
|---|---|
| Auckland | 769 |
| Christchurch | 5 |
| Gisborne, New Plymouth, Masterton | 3 each |
| Timaru, Ashburton | 2 each |
| Dunedin, Whangārei, Whakatāne, Waimate | 1 each |

Examples, all on `/public-art/new-zealand/auckland/`:

- 16 *Gibbs Farm*, 50 km from central Auckland (Kaipara)
- 3240 *Manuhiri*, 58 km (near Ōmaha)
- 4826 *Kariotahi Beach Toilet*, 46 km (near Waiuku)
- 4517 *Stone Cube Cutters Drury*, 31 km
- 4742 *Papakura Heron*, 25 km
- 3906 *Great Oaks*, 30 km (beside Runciman)
- 4398 *Waiata Shores 2*, 21 km
- 1211 *Golden Goose Egg Chair*, 19 km

**Likely cause:** a slug clash in `assign-places.mjs`. A work with no town within reach falls back to `shortDistrict(district.name)`: "Auckland" → `auckland`, "Christchurch City" → `christchurch`, "Gisborne District" → `gisborne`. That is the same slug as the town page, so `load-public-art.mjs` resolves `p:auckland` to the town node, and the work lands on the city page instead of a district page. Their `area_id` is the district, which is how they show up.

This is also why Auckland Council Art Collection has the highest problem share of any large source (111 of its 385 works).

**Proposed fix:**
- *Loader (safe):* make the district fallback slug distinct from any town slug. Use the full district slug (`auckland-district`, `christchurch-city`, `gisborne-district`), or apply the `SCHEMA.md` clash rule (add the parent). Then re-run `clean-public-art.mjs` and the loader.
- *One-off SQL (safe now, needs redirects after launch):* create district pages for the 11 districts, and set `page_area_id = area_id` for works where `page_area_id` isn't an ancestor of `area_id`. It's a pure query (`area.path` doesn't contain `page_area_id`), with no judgement involved. Auckland may need a better split than one 769-work "Auckland district" page (Rodney, Franklin, Waitākere…), which is a product decision.
- *Smaller, separate issue (manual, 9 works):* works just outside a small place's reach that fell to the big town: 2544 *Harawene* and 2550 *Hinemoa and Tūtānekai* (Rotorua page, beside Hinemoa Point and Lake Ōkareka), 190 *Te Pou Kaitiaki o Orewa* (Hibiscus Coast page, 1.3 km from Ōrewa), 5353 *Mural in Waldronville* (Dunedin page).

The coordinates themselves are clean. No work is outside New Zealand, at 0,0 or missing a point. Apart from this clash, no work is unreasonably far from its page: the other "far" cases are Auckland suburbs 12–15 km from the city centre, and three district pages (Waitaki, Westland, Far North) that are large by nature.

## 3. Type is `other`

**Count:** 689 published (244 indexable): 742 in all, of which 391 have a raw type and 351 none.

| Raw type | Works | Main source |
|---|---|---|
| "Public art" | 173 | Coastal Arts Trail (148 of its 163 works) |
| "Transitional City Project" | 37 | WTS |
| "Artwork" / "Culture / Heritage" | 27 / 27 | Christchurch City Council, Rotorua |
| "Information Board", "plaque", "commemorative plaque", "milestone" | 29 | Rotorua, Wikidata (most already unpublished) |
| "gate", "lychgate", "Architecture", "Retaining Wall" | 21 | Wikidata, OSM |
| (blank) | 351 | OSM 214, Auckland Council 96, New Plymouth 24 |

Waka Kotahi: 20 of its 21 works are `other`.

Examples:

- 2702 *From the Mountains to the Sea*, 2741 *Round and Around*, 2780 *The Nectar Eaters*, 2820 *Rangi and Papa* (Coastal Arts Trail, "Public art")
- 1718 *Spotlight Project - Welcome to the City*, 2027 *Rad Bikes*, 2169 *Dance-O-Mat* (WTS, "Transitional City Project")
- 27 *St Peter's Lytchgate*, Waipawa (a lychgate, not artwork)
- 1326 *Park Terrace Gun Emplacement*, Lyttelton (Christchurch City Council, "Artwork")
- 7940 *Whakapapa Sign*, Iwikau Village (OSM: a sign)
- 1295 *The Great Forest*, Auckland (no raw type)

**Likely cause:** the `TYPE` list in `clean-public-art.mjs` doesn't map these labels, and several collectors don't pass a type at all (Auckland Council `type: null`; Coastal Arts Trail hard-codes "Public art").

**Proposed fix:**
- *Loader (safe):*
  - Take the type from the title when the raw type is generic ("Public art", "Artwork"), as is already done when the type is blank: a title ending "Mural", "Pou", "Statue"… settles it.
  - Map "Transitional City Project" to a new `installation` type, or to `other` on purpose with a label.
  - Hide "gate", "lychgate", "Architecture", "Retaining Wall", "sign" as `not-artwork`, as is done for plaques.
- *One-off SQL (safe):* `is_published = false, hidden_reason = 'not-artwork'` for the gate, lychgate, retaining wall and sign rows (about 25).
- *Manual:* the rest. Auckland Council's own site has a type for each work that the collector never read.

## 4. Titles

**Count:** 498 published works (213 indexable) across the kinds below. Some works have more than one.

### 4a. Location codes treated as real titles: 165 works (74 indexable)

NZOA names many works by street plus a number glued on ("Cross St6"). The address detector in `clean-public-art.mjs` (`STREET`) needs a word boundary before the number, so "St6" and "Rd2" pass as real titles (`title_kind = 'given'`) and some become indexable.

Examples:

- 5856 *Cross St6* (Auckland, indexable)
- 5590 *Great North Rd12* (Auckland, indexable)
- 5804 *Berrymans Lane2* (Palmerston North, indexable)
- 5619 *Service Lane62* (Taupō District, indexable)
- 5289 *Bounty Lane1* (Mount Maunganui)
- 3826 *Sandspit Rd2* (Waiuku)
- 4019 *Dominion Rd4* (Auckland)
- 6120 *Hereford St carpark* (Christchurch)
- 4102 *Mettam Dr a* (Auckland)

*Fix (loader, safe):* change `STREET` to allow a glued number or letter (`\b(st|rd|…)\s*\d*[a-z]?$` without the trailing `\b`, and match "St6"). These become `title_kind = 'place'` with display titles like "Mural on Cross Street", which also takes them out of the index.

### 4b. Descriptions used as titles: 42 works (23 indexable), 29 of them from Rotorua Lakes Council

The Rotorua app layer has no title field. The collector uses `Description`, which holds a short description or a place name.

Examples:

- 2495, 2500, 2505, 2509 *Power box paintings* (18 works)
- 2516, 2520, 2524 *Carved ancestral figure* (10 works)
- 2481 *Stained Glass - Library*
- 2530 *Rachel Pool*
- 2542 *Rotorua Museum*
- 726 *Stained glass (leadlight) windows above vestibule: Church of the Holy Cross* (publicart.nz)

*Fix:*
- *Loader (safe):* for Rotorua's app layer, treat `Description` as a title only when the trail layer or another source agrees. Otherwise set `title = null` (an "Untitled painted box", "Untitled pou") and keep the text as `type_raw`.
- *Manual:* the long publicart.nz titles are real catalogue titles. Leave them.

### 4c. One title repeated on one page: 187 works (107 indexable)

Examples:

- *Green and White Fence* ×15 (Auckland, OSM)
- *Street Art Trail* ×12 (Dunedin, OSM: the trail's name copied onto each point)
- *All Of This Is For You* ×15 and *I See You...* ×10 (Christchurch, WTS)
- *Obscure and Reveal* ×8 (Christchurch, WTS)
- *Pōtaka* ×7 (Auckland, OSM)
- *Community mural* ×5 (Martinborough, South Wairarapa)

**Likely cause:** OSM mappers tag each piece of a series or trail with the series name. WTS lists a festival or programme title as the title of each mural.

*Fix (manual):* where it's a trail or programme name (Street Art Trail, the WTS programme titles), move it out of `title` and treat the work as untitled. Where it's a genuine series (Green and White Fence, Pōtaka), add a number or keep the title with the artist in the slug.

### 4d. Placeholders: 12 works (6 indexable)

Examples: 476, 1482, 6920, 7177 *Pou*; 845 *Sculpture*; 1110 and 2727 *Mural*; 6734 and 6736 *Street Art* (Dunedin); 6111 *Untitled1*, 5541 *Untitled2*, 3764 *Untitled3* (NZOA).

*Fix (loader, safe):* extend `blankTitle` to treat a bare type word, and "Untitled" with a glued digit, as no title.

### 4e. Quoted titles: 64 New Plymouth works (72% of that source)

Examples: 2621 *"Patchwork Flow"*, 2629 *"Raven Amidst the Droplets"*, 2657 *"Ascent in Blue"*, 2635 *"Monochrome Fantasia"*. These are also the works credited to "artist name" (§6).

*Fix (one-off SQL, safe):* `title = btrim(title, '"“”')`. Then strip quotes in the collector.

### 4f. Artist inside the title: 29 works (Horowhenua District Council: 23 of 23)

Examples:

- 3096 *Birds by Wendy Hodder*
- 3102 *Breaching Whale by Moana Lambert*
- 3105 *WWll by David Bang*
- 3108 *Phoenix by Stephanie Tarrant*
- 3117 *Transformation by Wendy Hodder* (all in Levin and Weraroa, none with a credit)
- 2607 *United-Divided by Phil Price* (Palmerston North)
- 6813 *Larger than Life Series #2 by Owen Dippie* (Tauranga, OSM)

*Fix:*
- *Loader (safe):* the Horowhenua My Maps placemark name is "Title by Artist". Split it as the Coastal Arts Trail collector already does, which gives 23 works a credit.
- *Manual:* the rest.

### 4g. All capitals: 22 works (11 indexable)

Examples: 1308 *TWICE*, 1513 *STOP LOOK LISTEN THINK*, 2078 *LIFE AND HOPE*, 1792 *INNOVATE*, 1823 *DO NOT PRESS*, 2804 *TANE*, 894 *ARFT*.

*Manual:* some are lettering works whose capitals are the work (*DO NOT PRESS*, *FREE PALESTINE*, the tag *DEFTAG*), so don't bulk-convert. *TANE* should be "Tāne".

## 5. Likely duplicates not merged

**Count:** 287 pairs, 289 published works (100 indexable), within 50 m.

| Kind | Pairs |
|---|---|
| Same real title, same source | 170 |
| Same artist, one side untitled, same source | 95 |
| Same artist, one side untitled, different sources, 15–25 m apart | 22 |

Examples across sources (the likeliest real duplicates):

- 1734 *Untitled mural* (WTS) ↔ 6170 *Can You Dig It* (NZOA), 15 m, Christchurch
- 1636 *Untitled mural* (WTS) ↔ 6600 *Te Pakau Maru* (NZOA), 22 m
- 1651 *Untitled mural* (WTS) ↔ 6203 *Wahine Takeover* (NZOA), 19 m
- 1778 *Untitled painted box* (WTS) ↔ 3796 *Huia* (NZOA + OSM), 17 m
- 3036 *Untitled mural* (Boon) ↔ 5431 (NZOA), 18 m, Hamilton

Examples within one source:

- 5957 ↔ 6041 *Seaton Bay* (NZOA), 0 m, Dunedin
- 2508 ↔ 2509 *Power box paintings* (Rotorua), 43 m (§4b)
- 1448 ↔ 1449 *Concrete Engraving* (Christchurch City Council), 16 m
- 5588 ↔ 5593 *Corban Estate* (NZOA), 50 m

**Likely cause:** `clean-public-art.mjs` merges across sources only within 15 m when one side is untitled. WTS and NZOA pin the same Christchurch walls 15–25 m apart. Same-source pairs were never merged by design, which is right for numbered series but not for NZOA's repeated entries.

Watch This Space has the highest share: 127 of its 826 works.

**Proposed fix (manual):** add these 287 pairs to `validation/review-duplicates.json` and work through them. Each merge sets `merged_into` (which keeps the address resolving). Don't widen the auto-merge radius: at 25 m the same artist often has two different murals on one block.

## 6. Artist credits that aren't people or groups

**Count:** 239 published works (75 indexable); 103 artist rows.

| Kind | Credits | Examples |
|---|---|---|
| Placeholder text | 124 | "artist name" (65), "Various" (42, in 18 district rows), "Unknown" (10), "Multiple Artists", "Artist Unknown", "various artists", "Unknown Others" |
| A source field, not a credit | 2 | "Editor" (Wellington), "EDITOR" (New Plymouth) |
| Half of "X and Y Surname" | 58 | "Charles" (53, from "Charles and Janine Williams"), "John" (John and Jenny Skudder), "Roy" (Roy and Eva Harkness), "Joshua" (Joshua and Luke Findlater) |
| Descriptions | 33 | "Tracy Underwood in collaboration with students from Wellington East Girls College", "Enviroschools project involving many artists", "Diane Prince in collaboration with artists from Ngāti Pōneke o Pipitea Marae" |
| Initials, stray characters or lone words | 26 | "CH", "A", "AV", "B. B.", "JM", "6?", "​Cinzah" (zero-width space) |
| Qualifier inside the name | 4 | "Tuti Tukaokao (presumed)", "Jim Allen (presumed)", "Grant Hamarama Smith Marunui (Lead Carver)" |

Examples:

- **2376 *Untitled mural*, Wellington (Te Aro, by the Bucket Fountain), credited to "Editor"**, at `/wellington/untitled-mural-editor`. 2343 *Untitled artwork*, New Plymouth, credited to "EDITOR".
- 2618 *"Woven Serpent Dance"*, 2619 *"Royal Mystique"*, 2635 *"Monochrome Fantasia"*, 2657 *"Ascent in Blue"* (New Plymouth), credited to "artist name"
- 4878 *Otara Pukeko* (Auckland), 4888 *Mural on Colombo Street* (Christchurch), 2747 *Kārearea* (Whanganui), credited to "Charles" plus "Janine Williams"
- 296 *Statue of Moses* and 26 *South African War Artillery Memorial* (Auckland), credited to "Unknown"
- 1312 *VAANA Peace Mural* (Auckland) and 6090 *A Hand for Christchurch*, credited to "Various"
- 8057 *111 Symonds St Throw Ups (Graffiti)* (Auckland, OSM), credited to "6?"

**Likely cause:**
- **"Editor" and "artist name":** the council ArcGIS layers' `Artist` field holds GIS edit metadata or an unfilled template value. The New Plymouth street-art sheet literally has "artist name" in the column; the Wellington murals layer has "Editor". `splitArtists(a.Artist)` takes whatever is there.
- **"Charles":** `splitArtists` splits on `\band\b`, so "Charles and Janine Williams" (the Auckland duo) becomes "Charles" + "Janine Williams". That is also why Janine Williams' count is inflated.
- **"Various" and "Unknown":** `splitArtists` drops "unknown" and "anonymous" but not "Various", "Multiple Artists", "Artist Unknown" or "Unknown Others". "Unknown" itself survives from sources that don't go through `splitArtists` (Auckland Council, Wikidata).
- The loader then makes one "Various" artist per district, and puts the junk name into the slug.

**Proposed fix:**
- *One-off SQL (safe):* delete the credits named "artist name", "Editor", "EDITOR", "Various", "various artists", "Multiple Artists", "Unknown", "Artist Unknown", "Unknown Others" (123 credits), then delete artists left with no credits. Re-slug the 172 affected works while they're still `noindex` (a slug without the artist part).
- *One-off SQL (safe):* replace each "Charles" + "Janine Williams" credit pair with one credit, "Charles and Janine Williams" (kind `collective`). Do the same for the three other split pairs.
- *Loader (safe):*
  - Never split on "and" when the part before it is a single capitalised word and the part after it is "First Surname".
  - Add the placeholders above to `splitArtists`' drop list, and run every collector's names through it.
  - Strip `\u200b` and `\ufeff`.
  - Move "(presumed)" and "(Lead Carver)" into `role` or a note.
- *Manual:* the 20 initials and stray characters. Some are real tags (BMD, DTR, FAT, TMD are genuine crews and aren't flagged); "CH", "A", "6?" need checking. The 33 description credits should become a main artist plus a `community` role credit.

## 7. `is_indexable` set where it shouldn't be

**Count:** 240 indexable works (8% of the 2,930) that would be thin or wrong pages in search:

| Reason | Works |
|---|---|
| Title is a location code, description or placeholder (§4) | 101 |
| Likely duplicate of another indexable work (§5) | 89 |
| Only credit is a placeholder (§6) | 34 |
| On a stacked stand-in point (§10) | 16 |

Examples: 5856 *Cross St6*, 4859 *Berrymans Lane11*, 5292 *Pukuatua St2*, 2524 *Carved ancestral figure*, 296 *Statue of Moses* ("Unknown"), 1585 *Drips* and 1964 *All Of This Is For You* (duplicates), 1170 *Te Hekenga Mai* (stacked point).

The reverse check found nothing: no published work with a real title, a real artist and two of year, materials and size is wrongly left out. (Place text isn't stored, so that rule can only be re-checked against year, materials and dimensions.) No unpublished work is indexable.

**Likely cause:** `clean-public-art.mjs` computes `indexable` from `title_kind`, `artists.length` and field counts, so it inherits the errors in §4–6.

**Proposed fix (safe in bulk, after §4–6):** recompute with the same rule as `src/app/admin/public-art/actions.ts` (`indexable()`). Add two conditions: no indexable work while it's in an open duplicate pair, and none on a `locality`-precision point shared with two or more others.

## 8. Type doesn't match materials or title

**Count:** 73 published (40 indexable). publicart.nz 31, Christchurch City Council 14, Coastal Arts Trail 12, South Wairarapa 5 of 13.

Examples:

- 4 *Auckland Women's Suffrage Memorial*: `mural`, "concrete, ceramic, stainless steel"
- 799 *Pacific Voyages [Cook Bicentenary Mural]*, Gisborne: `mural`, "Wood, Bronze, Cork"
- 967 *Northern Lights* and 872 *Holy City*: `mural`, "Glass" (stained glass: `window`)
- 1069 *Women's Suffrage Centenary Project*: `mural`, with "Fountain mechanism"
- 971 *Te Ao o Ngā Atua/Te Waka o Aoraki*, Christchurch: `carved-post`, "Customwood/MDF, Paint"
- 819 *City Centennial Mural*, Invercargill: `sculpture` (raw "Wall Mounted Sculpture")
- 1143 *Hamilton Gardens Mural* and 884 *Kōruru, Wheku and Manaia Mural*: `carved-post`
- 2840 *Watt Fountain (1881)*, 2838 *Bell Tower*, 2843 *Durie Hill Elevator*, 2846 *PS Waimarie*, 2848 *Virginia Lake (Rotokawau)*: `mural` (Whanganui street art map; see §12)

**Likely cause:** the order of `TYPE` rules in `clean-public-art.mjs` (a "mural" anywhere in publicart.nz's object types wins over its medium), and collectors that hard-code a type (Whanganui and WTS "Mural", Coastal Arts Trail "Public art").

**Proposed fix (manual):** many are genuine mixed cases. Relief murals in concrete, wood or tile are still murals, so materials alone can't decide. Use the list as a review queue. One loader rule is safe: a glass-only medium maps to `window`.

## 9. Size strings that can't be read

**Count:** 57 published (51 indexable) of the 863 with a size. Auckland Council 30, publicart.nz 27.

| Kind | Works | Examples |
|---|---|---|
| Metres where millimetres are meant | 7 | 7 *The Bush Markers* "H 4500 m"; 22 *Devonport First World War Memorial* "H 5180 m"; 1105 *Skyweave* "H3300 x W2700 m"; 1238 *Matakana Pt Wells Sculptural Markers* "H 2500 m"; 1244 *Moa Mountain* "H 9000 x W 6000 x D 1000 m" |
| A duration (video works) | 8 | 222 *The Flooded Mirror* "6 h 10 m duration"; 1188 *Bonus Play* "Duration 9 min 58 sec"; 1242 *Maungakiekie* "Duration 5 min 07 sec" |
| No number | 29 | 401 *Neighbourhood Picnic* "integrated work with multiple elements"; 1024 "TBC"; "various" |
| Number with no unit | 14 | 851 *The Rainbow* "H4000 x W12000"; 664 *Kimi/ You are Here* "5.5meter tall 3.7meter diameter"; 791 *Habitation* "Approx 6m2" |

**Likely cause:** the sources' own entries, copied as they are.

**Proposed fix:**
- *One-off SQL (safe):* `dimensions = null` for "TBC", "various" and the like.
- *Manual (7 rows):* the metre slips. The probable intent is millimetres, but a person should confirm.
- *Loader:* move durations to a separate field, or drop them.

## 10. Works stacked on one exact point

**Count:** 9 stacks of 3 or more (41 works, 40 published, 18 indexable), plus 56 exact pairs. All stacked works are already `location_precision = 'locality'`.

Examples:

- Boon: 15 works on one Hamilton point (2984, 2989, 2993, 2996, 2999, 3002…, all *Untitled sculpture*: the Boon sculpture trail's map marker)
- publicart.nz:
  - 827 *Marsden Chapel Transept Window*, 828, 1060, 1061 *Queen's Window*: 4 windows on one point, Auckland
  - 952, 975 *For Telethon*, 1124 *Tread the Night to Build the Day*, 1159: 4 works on one Christchurch point
  - 1167 *Ngā Pae Maumahara*, 1168, 1170 *Te Hekenga Mai*: Palmerston North
- Graffiato: 2924, 2925, 2927, Taupō District

**Likely cause:** the sources give one point per site or per trail.

**Proposed fix:** the cleaner already handles the map side (`locality`). Two more steps:
- Hide the 15 Boon trail sculptures from the map until real points exist (manual).
- Keep stacked works out of the index (§7, bulk).

Windows in one chapel sharing a point are fine.

## 11. Organisations recorded as `kind = person`

**Count:** 39 published works (12 indexable), 11 artist rows. Examples: Distranged Design (15 credits, WTS), Greening the Rubble (15, WTS), Italian Marble Company, Spruce Design, Rout Architects, Manuka Bay Studios, "Paul Dibble / Gow Langsford Gallery". Work examples: 1830 *Christ-Church Restoration City*, 1899 *Shine So Bright*, 2071 *Good Spot Car Planter*, 2153 *Te Ao Cafe*.

Schools, trusts and marae credited as makers (Te Hana Te Ao Marama Trust, Massey High School Students, Aronui Trust Carvers) are fine as credits and are already `collective`.

**Likely cause:** the `COLLECTIVE` regex in the loader has no "design", "studios", "company", "architects" or "rubble".

**Proposed fix:** a one-off SQL update setting `kind = 'studio'` or `'collective'` for these 11 rows (safe), and widen the loader regex. Split "Paul Dibble / Gow Langsford Gallery" by hand.

## 12. Years

**Count:**
- Out of range or reversed: 0. The cleaner cleared 3 impossible years, and `year_end` is always written equal to `year_start`; `year_circa` is never set.
- Taken from free text: 24 published works. Kaikōura street art map 13 of 26, Whanganui street art map 11 of 27.

Examples: 2838 *Bell Tower* 1874, 2841 *Cenotaph* 1914, 2842 *Durie Hill War Memorial* 1925, 2843 *Durie Hill Elevator* 1919, 2847 *Riverfront Walkway* 2007 (Whanganui), 2850, 2853, 2861 *Untitled mural* (Kaikōura District).

**Likely cause:** both collectors run `year()` over the description text (`year(html2text(a.description))`), which picks up the first year mentioned: the subject's date, not the painting's. Several Whanganui entries (Bell Tower, Royal Wanganui Opera House, PS Waimarie, Virginia Lake) may be the heritage subjects of murals, or heritage points on the map rather than artworks at all.

**Proposed fix:**
- *Loader (safe):* drop the description-year rule for these two sources, as was already done for Palmerston North.
- *Manual:* check the 13 Whanganui landmark points against the source map. Unpublish them if they're not artworks.

The publicart.nz murals from the 1930s–50s (690 *Nursery Panels* 1938, 702 *Human Endeavour* 1956) are genuine mid-century murals, not errors.

---

## Sources with a suspicious share of the problems

Share of each source's works with at least one problem from §2–12:

| Source | Works | With a problem | Main reasons |
|---|---|---|---|
| New Plymouth District Council | 89 | **100%** | "artist name" credits, quoted titles, blank types |
| Horowhenua District Council | 23 | **100%** | "Title by Artist" names, no credits |
| Waka Kotahi | 21 | 95% | All `other`, no titles |
| Coastal Arts Trail | 163 | 92% | "Public art" type |
| Palmerston North City Council | 17 | 88% | Blank types |
| South Wairarapa District Council | 13 | 85% | Repeated "Community mural", type mismatches |
| Whanganui street art map | 27 | 67% | Years from descriptions, heritage points typed as murals |
| Auckland Council Art Collection | 385 | 54% | Slug clash (§2), blank types, sizes |
| Kaikōura street art map | 26 | 50% | Years from descriptions |
| Rotorua Lakes Council | 167 | 44% | Descriptions as titles, duplicates |
| Watch This Space | 826 | 27% | Duplicates with NZOA, repeated programme titles |
| OpenStreetMap | 2,054 | 23% | Blank types, repeated series names |
| NZ Outdoor Art | 4,059 | 22% | Location-code titles, "Charles", Auckland clash |
| publicart.nz | 546 | 19% | Type and material mismatches, unreadable sizes |
| Wellington Sculpture Trust | 29 | 10% | — |

The small council layers are the worst by share: their artist and title fields aren't what the collectors assume. Two need a collector rewrite rather than per-row fixes: New Plymouth's street-art sheet (the `artist` column is a template value) and Horowhenua (title and artist share one name). By volume, NZ Outdoor Art and OpenStreetMap carry the most problem works.

## What can be applied in bulk, and what needs a person

**Safe to apply in bulk** (mechanical, no judgement; best done before launch while pages are `noindex`):

1. §2: give district fallback pages their own slug, and move works where `page_area_id` isn't an ancestor of `area_id` (788 published).
2. §6: delete placeholder credits ("artist name", "Editor", "Various", "Unknown", "Multiple Artists"…; 123 credits) and re-slug the 172 works whose address contains them.
3. §6: rejoin "Charles and Janine Williams" and the three other split pairs.
4. §1: remove the second credit on the 61 works that credit one person twice.
5. §4e: strip wrapping quotes from New Plymouth titles (64).
6. §4a, §4d: widen the address and placeholder title rules in `clean-public-art.mjs` (177), then re-run.
7. §11: set `kind` for the 11 organisation rows.
8. §9: null out "TBC" and "various" sizes.
9. §7: recompute `is_indexable` after the above.
10. Loader changes in §1, §3, §4b, §4f, §6 and §12, for the next import.

**Needs a person:**

1. §1: confirming artist matches across districts and spelling variants (the 755 pending matches, plus about 40 new ones). The schema's rule that a name alone never merges stays.
2. §5: the 287 possible duplicate pairs.
3. §3: about 350 blank or unmappable types.
4. §4b, §4c, §4g: Rotorua description titles, repeated series and programme titles, all-capitals titles.
5. §6: initials, stray characters and description-style credits (about 55).
6. §8: type and material mismatches (73).
7. §9: the 7 metre-for-millimetre sizes.
8. §10, §12: Boon trail points, and the Whanganui and Kaikōura landmark points.
9. §2: how to divide Auckland's district-wide works into pages (a product decision).

The bulk-safe list was applied on 21 December 2026 (see "Fixes applied" at the top). Nothing under "Needs a person" has been changed.

## How this was checked

The audit scripts read the tables through the REST API with the service key, using GET requests only, and analysed a local copy. They live outside the repo and can be recreated from the checks described here. Thresholds used:

| Check | Threshold |
|---|---|
| Far from page | 12 km for town pages, 60 km for district pages |
| Wrong page | over 3 km from its own page and four times nearer another page |
| Duplicates | within 50 m; same real title (not numbered), or a shared artist with one side untitled and the same type within 25 m |
| Stacks | identical coordinates, three or more works |
