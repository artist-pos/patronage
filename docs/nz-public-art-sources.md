# Public art in Aotearoa: data sources and permissions

Checked 20 December 2026. This is the working list behind the "Public art in Aotearoa" map
(`prototypes/culture-mode/map.html`) and the Culture Mode pitch. It is not legal advice.

## How the rules work here

- **Facts aren't owned.** Titles, artists, dates, materials, coordinates and status are facts. A
  compiled list as a whole can still be protected as a compilation under the Copyright Act 1994,
  so copying a whole unlicensed register carries some risk. We take facts only, link every work back
  to its source, and should still ask each source before a public launch.
- **Photos and written descriptions are owned** by whoever made them. Each needs permission.
- **Sculptures and photos:** under section 73 of the Copyright Act, anyone may photograph a
  sculpture or work of artistic craftsmanship that is permanently in a public place. That covers
  sculptures, carvings and pou.
- **Murals and photos:** murals and painted cabinets are graphic works, so section 73 does not
  cover them. Showing photos of them needs the artist's permission. For Chorus cabinets, Chorus's
  own terms say "the design remains the property of Chorus", so Chorus's permission is needed too.
- **OpenStreetMap is share-alike (ODbL).** The combined dataset `data/nz-open-art.json` includes
  OpenStreetMap data, so it must stay available under the ODbL with the credit "© OpenStreetMap
  contributors". Showing the data on a map only needs the credit.

## Free to use: open licences

`node prototypes/culture-mode/tools/collect-nz-open-art.mjs` rebuilds the dataset.

| Source | Licence | Works | What it gives |
|---|---|---|---|
| OpenStreetMap, `tourism=artwork` | ODbL 1.0 | 2,075 | Name, artist (when tagged), type, material, date, location. Coverage is uneven: about 40% are untitled. |
| Wikidata: sculptures, murals, statues, public art in NZ | CC0 | 683 | Title, creator, year, materials, district. The best-described source. |
| Christchurch City Council, [Public Place Art](https://opendata-christchurchcity.hub.arcgis.com/search?q=Public%20Place%20Art) | CC BY 4.0 | 143 | Council-owned works: site name, type, materials, install date, in service or not. Artist names are mostly blank. |
| Upper Hutt City Council, Points of Interest (art layer) | CC BY 4.0 | 62 | Title, artist, type, installation date. |

Open data alone: **2,665 works**. With the facts-only sources below, the map has
**4,242 works**, 475 of them confirmed by more than one source. 2,592 name an artist.

Credit line in use: "© OpenStreetMap contributors (ODbL), Wikidata (CC0), Christchurch City Council
and Upper Hutt City Council (CC BY 4.0)".

## No licence stated: facts taken, permission still needed for the rest

Decision (20 December 2026): where a source states no licence, we take the facts only. That
means title, artists, type, year, materials, dimensions, place, status and coordinates, with a
link back on every work. We take no photographs and no written descriptions.
`node prototypes/culture-mode/tools/collect-nz-facts-art.mjs` writes these to
`data/nz-facts-art.json`, then merges everything into `data/nz-public-art.json`, which the map reads.

Collected as facts only: publicart.nz, Watch This Space (its public mural pages, about one every
0.7 seconds, never its `/api`), Auckland Council Art Collection, Graffiato, the Horowhenua and
Horowhenua Chorus cabinet Google My Map, New Plymouth District Council and Waka Kotahi.

**Not collected, because their terms forbid it:** Marlborough District Council and Street Art Cities.

Ask the sources below before using their photos or descriptions, or before any public launch built on their records.

| Source | Works | What it has | Terms found | Who to ask |
|---|---|---|---|---|
| [publicart.nz](https://publicart.nz) (Public Art Heritage Aotearoa New Zealand, Massey) | 552, of which 479 are still visible | National register of 20th-century public art: artists, coordinates, dates, materials, condition (lost, destroyed, painted over), descriptions, photos | No licence, no terms page | Co-directors, via "Get in touch" on their About page. Best fit as a partner: they track condition and loss. |
| [Watch This Space](https://watchthisspace.org.nz) (Ōtautahi Christchurch) | 833 murals, 289 artists | Title, artists, status, medium, suburb, coordinates, artist bios, photos | No licence. robots.txt blocks `/api`. | The trust, via their site. A crowdsourced charity with the same aims. |
| Auckland Council, [aucklandpublicart.com](https://www.aucklandpublicart.com) | 385 (already in the Culture Mode demo) | Full collection records and photos | No licence on the site | Auckland Council Public Art team. **The live demo already shows six of these works' photos, so this one is urgent.** |
| [Graffiato](https://taupostreetart.com/map/) (Taupō) | 75 | Title, coordinates, status (completed, work in progress, "gone, but not forgotten"), thumbnail, link | No licence | Graffiato festival team |
| Chorus cabinet art | Hundreds nationally. Example: Horowhenua's map has 23. | Council-made Google My Maps per district, which export cleanly to KML. Chorus's gallery has photos but no locations. | Chorus owns the designs. Council maps have no stated licence. | Chorus, with an offer: a better map with images for their programme. Then each council that made a map. |
| Boon (Kirikiriroa Hamilton) | About 100 murals (not collected yet) | Boon's own map page is gone (404), and no other Hamilton mural map was found. (tourismhamilton.com is Hamilton, Ontario.) | No licence | Boon Arts: ask for their mural list. |
| New Plymouth District Council, Public Art and Trail Routes | 24 | Title, artist, type, year, commissioner, narrative | No licence on the layer | NPDC GIS team. Their GeoHub may already carry a general open licence: worth one email. |
| Waka Kotahi NZTA, Kaikōura tekoteko, pouwhenua and murals | 21 | Type and location only | No licence on the layer | NZTA. Small, but culturally significant. |

### Excluded: terms forbid reuse

| Source | Works | Terms |
|---|---|---|
| Marlborough District Council, Street Art Locations | 72 | Licence forbids use outside the council's intended purpose. Ask the council. |
| [Street Art Cities](https://streetartcities.com/open-data) | Unknown | Open data is for academic use only. Commercial use goes through their Partner Program. |

## Looked for but not available

- **Wellington City Council's sculpture dataset:** removed from data.govt.nz ("Item does not exist").
  OpenStreetMap and Wikidata cover much of Wellington's sculpture.
- **Palmerston North's art map:** the council site blocks automated requests.
- **Dunedin, Napier, Tauranga:** PDF maps or apps only, about 30 to 50 works each. Small enough
  to enter by hand later.
- **The old open register of NZ murals:** not found. A likely candidate is a Google Fusion Tables
  map, since Google shut that service down in 2019 and many community maps went with it.

## Suggested order to ask

1. Auckland Council: the live demo already shows its photos.
2. Public Art Heritage Aotearoa (publicart.nz): national coverage, and they track loss.
3. Watch This Space: Christchurch murals, which no open source covers well.
4. Chorus: cabinets nationally, with a better-map offer.
5. Graffiato and Boon: festival murals with good records.
