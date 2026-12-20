# Public art record: validation, 20 December 2026

The 8,364 merged works have been cleaned to 8,199 and are ready to load (fixes below). One licence question also needs an answer before launch. Every work has coordinates inside New Zealand and a region, and all but 7 have a district. Every work gets a permanent address that doesn't clash with any other.

Run again with:

```
node prototypes/culture-mode/tools/validate-public-art.mjs
node prototypes/culture-mode/tools/fetch-nz-places.mjs
node --max-old-space-size=4096 prototypes/culture-mode/tools/assign-places.mjs
```

The outputs go to `data/validation/`. The OpenStreetMap boundary files (about 40 MB) and `placed.json` are git-ignored; `profile.json`, `places-summary.json` and `duplicates.json` are kept.

## Fixes applied (`clean-public-art.mjs`)

```
node --max-old-space-size=4096 prototypes/culture-mode/tools/clean-public-art.mjs
node prototypes/culture-mode/tools/load-public-art.mjs          # dry run; --apply writes, after migration 240
```

The cleaned data goes to `data/import/works.json` and `places.json`. Duplicates left for a person go to `validation/review-duplicates.json`.

| | Before | After |
|---|---|---|
| Works | 8,364 | 8,199 (165 merged into others, sources kept) |
| Published | — | 8,145 (54 held back: 30 plaques and boards, 24 indoor) |
| Indexable | 3,243 | 2,930 |
| Real titles / place-name titles / untitled | — | 5,569 / 879 / 1,751 |
| "Other" type | 845 | 742 |
| Impossible years | 3 | 0 (cleared) |
| Approximate locations flagged | — | 121 |

- **Duplicates:** merged automatically only across different sources: the same title within 60 m, or one side untitled with the same artist within 15 m. 715 pairs are left for review. Merged records keep every source and list the ids they absorbed, so old addresses can redirect.
- **Place-name titles:** treated as stand-ins only from NZ Outdoor Art and Watch This Space, which name murals by location. Elsewhere a place name is usually the real title ("Parihaka"). They show as "Mural on Welles Street" or "Sculpture in Waiuku"; untitled works show as "Untitled sculpture".
- **Statuses:** `status_recorded` is true for only 1,670 works. The other pages say "last recorded".
- **Profile links:** the loader links an artist credit to a profile only when exactly one artist profile has that full name. That gives 5 artists now. Claims do the rest.

Migration 240 gained `merged_from`, `title_kind`, `title_display`, `status_recorded`, `location_approximate` and `hidden_reason`. The coverage view now counts precisely located works and recorded statuses.

## Licence position

| | Works | Share |
|---|---|---|
| Backed by at least one open source (CC0, CC BY 4.0, ODbL) | 2,665 | 32% |
| Resting only on "facts only" sources | 5,699 | 68% |
| Resting on NZ Outdoor Art alone | 3,463 | 41% |

**The question for launch is NZ Outdoor Art.** Individual facts (a title, an artist, a place) can't be owned. But in New Zealand a compilation can be protected by copyright for its selection and arrangement, and 41% of the record comes from one compilation, an archived Google My Map. Taking facts work by work is low risk; republishing most of one compilation is less clearly so. We already need to contact its people (via facebook.com/nzoutdoorart) about photographs. Ask for permission to use the dataset in the same message. If they refuse, those works stay unpublished until another source, a contribution or a council confirms them.

The next largest facts-only sources are Watch This Space (767 sole-source works) and publicart.nz (433). Both are smaller, and both overlap with open data in places.

## Fixes before loading

1. **Duplicates.** 883 pairs flagged:
   - 365 strong: the same title within 60 m, across sources. Merge these automatically, keeping both sources.
   - 225 probable: one side untitled, same artist. These need review.
   - 293 to check: different titles by the same artist within 15 m. These are often neighbouring works, sometimes one work named twice ("Rolleston Statue" and "William Rolleston").

   636 pairs sit inside a single source, mostly numbered series such as "Library Lane 1" and "Library Lane 2". These are usually separate works. Every merge adds a redirect from the dropped address.
2. **Address titles.** About 900 titles are a street or place name ("Welles St", "Seccombes Rd", "Henderson 2"), 892 of them from NZ Outdoor Art. Show these as "Mural on Welles Street" and don't count them as titled for indexing. That lowers the indexable count from 3,243 to 2,934.
3. **Types.** 40 or so raw labels map to 10 types: mural 3,637, sculpture 2,052, painted box 1,054, pou 325, statue 323, mosaic 58, window 44, memorial 17, fountain 9, other 845. "Other" needs a pass. It includes 394 works with no type at all, 16 information boards, 15 indoor works and 7 commemorative plaques, which may not belong on a public art map.
4. **Statuses.** 16 raw statuses map to 9. 7,985 works are standing or unknown, 296 removed ("Gone" from NZ Outdoor Art accounts for 263), 22 in storage, 17 destroyed, 13 lost, 4 private, 3 covered. 80% of works had no status, so "standing" means "not known to be gone". The page should say "last recorded" rather than claim the work is there.
5. **Small data errors.** 3 impossible years (207, 202 and 1839 for a Ballance statue); 81 works with low-precision coordinates; one point in Hamilton holding 15 works, which looks like a town centre used as a stand-in for real locations. These should be marked as approximate until someone fixes them.

## Place hierarchy

Boundaries and places come from OpenStreetMap: 17 regions, 66 districts, 6,432 named places.

| | Result |
|---|---|
| Works with a region | 8,364 (all) |
| Works with a district | 8,357 (7 offshore) |
| Placed in a town or city | 7,473 |
| Placed by district (outside any town) | 891 |
| Distinct places (address level) | 379 |
| Places with 10 or more works | 74 |
| Places with one work | 134 |
| Places matching a Patronage city | 74 of 93 cities, holding 7,085 works |

Largest places: Auckland 2,428, Christchurch 1,522, Wellington 414, Rotorua 276, Hamilton 249, Taupō 189, New Plymouth 157, Palmerston North 132, Dunedin 128, Whangārei 124.

Auckland as a single place holds 2,428 works. Its page needs the suburb list (every work has a suburb where OpenStreetMap has one) or it becomes an endless list. Suburbs stay a filter, not an address level.

Places with one work get a page but aren't indexed until they have more, so no index entry is a single item.

## Addresses

- Pattern: `/public-art/new-zealand/<place>/<title-artist>`. Untitled works use the artist, or the suburb and type.
- 1,245 clashes were resolved by adding the year or a number. All 8,364 addresses are unique.
- The longest address is 117 characters.
- Every work also gets a short code for plaques (`/a/<number>`).

## Schema

Migration `supabase/migrations/240_public_art.sql` (not yet run), with types in `src/types/database.ts`:

- **`public_art_places`:** the address level, linked to `regions`, and to `cities` where they match.
- **`public_artworks`:** the record, holding the full location chain (country, region, district, locality, suburb, coordinates), the normalised type and status beside the source's own wording, `is_indexable`, a claim, and a short code.
- **`public_artwork_artists`:** names in order, with `profile_id` when the artist is on Patronage.
- **`public_artwork_sources`:** every source with its licence and whether it is open.
- **`public_artwork_redirects`:** old addresses after merges and renames.
- **`public_art_suggestions`:** "Suggest a work". It is written only by the server action, with the opportunity tip's spam guards, and read by admins.
- **`public_art_district_coverage`:** a view of works, how complete they are and their claims per district, for rating coverage as emerging, developing or established.
