/* ==================================================================== *
 *  Culture Mode demo: content and presentation settings.               *
 *  The page (index.html) reads these; so does tools/precompute-routes. *
 *                                                                      *
 *  Three kinds of information, kept apart:                             *
 *   - council:  facts from the Auckland Council Art Collection record  *
 *   - curated:  the story written for this demo                        *
 *   - patronage: the persistent record and the artist profile          *
 *  Every work carries `provenance` saying where each part came from    *
 *  and whether it has been checked. Nothing unchecked should be shown  *
 *  to Apple: see `verified` below.                                     *
 * ==================================================================== */

const DEMO_CONFIG = {
  origin: { name: "My Location", coords: [174.76265, -36.85475] }, // Queen St, by Myers Park
  destination: "queens-wharf",   // the journey the pitch rehearses
  presentationMode: true,        // routes come from data/routes.json; no live routing
  routesUrl: "data/routes.json",
  walkingSpeed: 1.3,             // m/s, used for every time shown
  legSeconds: [9, 14],           // on-screen length of each walking leg
  minutesAtStop: 5,              // simulated time spent with each artwork
  startClock: [9, 41]
};

const WORKS = [
  {
    id: "waharoa",
    category: "Public Artwork",
    glyph: "gate",
    title: "Waharoa",
    area: "Aotea Square",
    artist: "Selwyn Muru",
    artistId: "selwyn-muru",
    year: "1990",
    medium: "Macrocarpa, copper, steel armature",
    dimensions: "H 7000 mm",
    place: "Aotea Square, facing Queen Street",
    access: "Open 24 hours",
    coords: [174.763444, -36.852028],
    record: "PTRN-AKL-0001",
    custody: [
      { when: "1990", what: "Made by Selwyn Muru" },
      { when: "Today", what: "Auckland Council Art Collection" }
    ],
    story: [
      "A waharoa is a carved gateway: the threshold at the entrance to a marae or pā, where one space becomes another.",
      "Selwyn Muru's Waharoa stands at the edge of Aotea Square, the civic heart of the city. Walking through it, you pass from Queen Street into a shared public space."
    ],
    provenance: {
      source: "Auckland Council Art Collection",
      sourceId: "3292",
      sourceUrl: "https://www.aucklandpublicart.com/artworks/3292",
      imageCredit: "Auckland Council",
      imageLicence: null,        // to confirm with the council before showing outside
      lastVerified: null,
      verified: { facts: true, story: false, artist: false, images: false }
    }
  },
  {
    id: "lighthouse",
    category: "Public Artwork",
    glyph: "house",
    title: "The Lighthouse / Tū Whenua-a-Kura",
    short: "The Lighthouse",
    area: "Queens Wharf",
    artist: "Michael Parekōwhai",
    artistId: "michael-parekowhai",
    year: "2017",
    medium: "Wood, steel, stainless steel, ceramic, copper, resin, aluminium, glass, paint, electrical components",
    dimensions: "H 8500 × W 8000 × D 6000 mm",
    place: "Queens Wharf",
    access: "Open 24 hours · best after dark",
    coords: [174.768833, -36.840167],
    record: "PTRN-AKL-0003",
    custody: [
      { when: "2017", what: "Made by Michael Parekōwhai" },
      { when: "2017", what: "Gifted to the people of Auckland by Barfoot & Thompson Limited" },
      { when: "Today", what: "Auckland Council Art Collection" }
    ],
    story: [
      "At the end of Queens Wharf stands a full-size state house. Look through its windows: inside, a stainless steel figure of Captain James Cook sits beneath a ceiling of neon light.",
      "The work brings the most ordinary New Zealand home to the edge of the harbour, and asks who arrived here, and whose home this was."
    ],
    provenance: {
      source: "Auckland Council Art Collection",
      sourceId: "3986",
      sourceUrl: "https://www.aucklandpublicart.com/artworks/3986",
      imageCredit: "Auckland Council",
      imageLicence: null,
      lastVerified: null,
      verified: { facts: true, story: false, artist: false, images: false }
    }
  },
  {
    id: "waimahara",
    category: "Light Installation",
    glyph: "wave",
    title: "Waimahara",
    area: "Myers Park",
    artist: "Graham Tipene",
    artistId: "graham-tipene",
    year: "2024",
    medium: "Digital interactive and mixed-media installation",
    place: "Myers Park Underpass, City Centre",
    access: "Open 24 hours · best after dark",
    coords: [174.762306, -36.854083],
    record: "PTRN-AKL-0004",
    photos: [2, 0, 3, 1],
    custody: [
      { when: "2024", what: "Made by Graham Tipene" },
      { when: "Today", what: "Auckland Council Art Collection" }
    ],
    story: [
      "Under the Mayoral Drive overpass, a sweep of blue light falls from the concrete like water. Waimahara remembers the stream that once ran down this valley.",
      "Tuna (eels) glow inside a hīnaki, a woven trap, and a microphone shaped like a kauri seed pod invites passers-by to add their voices."
    ],
    provenance: {
      source: "Auckland Council Art Collection",
      sourceId: "4208",
      sourceUrl: "https://www.aucklandpublicart.com/artworks/4208",
      imageCredit: "Auckland Council",
      imageLicence: null,
      lastVerified: null,
      verified: { facts: true, story: false, artist: false, images: false }
    }
  },
  {
    id: "light-weight-o",
    category: "Public Artwork",
    glyph: "ring",
    title: "Light Weight O",
    area: "O'Connell Street",
    artist: "Catherine Griffiths",
    artistId: "catherine-griffiths",
    year: "2018",
    medium: "Glass, steel, brass",
    dimensions: "Dia 2400 × W 90 mm",
    place: "Suspended between 5 and 10 O'Connell Street",
    access: "Open 24 hours",
    coords: [174.767194, -36.847139],
    record: "PTRN-AKL-0005",
    photos: [1, 3, 2, 4],
    custody: [
      { when: "2018", what: "Made by Catherine Griffiths" },
      { when: "Today", what: "Auckland Council Art Collection" }
    ],
    story: [
      "Look up. Hung on wires above O'Connell Street, a mirrored disc 2.4 metres across turns the lane into a reflection of itself: heritage facades, passing cloud, you.",
      "Catherine Griffiths works with letters, and the title says the rest: an O, made light enough to float."
    ],
    provenance: {
      source: "Auckland Council Art Collection",
      sourceId: "4134",
      sourceUrl: "https://www.aucklandpublicart.com/artworks/4134",
      imageCredit: "Auckland Council",
      imageLicence: null,
      lastVerified: null,
      verified: { facts: true, story: false, artist: false, images: false }
    }
  },
  {
    id: "resting-waka",
    category: "Public Artwork",
    glyph: "boat",
    title: "Te Waka Taumata o Horotiu (Resting Waka)",
    short: "Resting Waka",
    area: "Queen Street",
    artist: "Fred Graham",
    artistId: "fred-graham",
    year: "2008",
    medium: "Steel on concrete base",
    dimensions: "H 7000 mm",
    place: "Corner of Queen and Swanson Streets",
    access: "Open 24 hours",
    coords: [174.765989, -36.846392],
    record: "PTRN-AKL-0006",
    custody: [
      { when: "2008", what: "Made by Fred Graham" },
      { when: "Today", what: "Auckland Council Art Collection" }
    ],
    story: [
      "Two steel forms rise seven metres above the footpath: the tauihu (prow) and taurapa (stern-post) of a waka. The hull between them is left to you.",
      "Queen Street follows the valley of the Horotiu stream. Here, at its lower end, the waka rests."
    ],
    provenance: {
      source: "Auckland Council Art Collection",
      sourceId: "3366",
      sourceUrl: "https://www.aucklandpublicart.com/artworks/3366",
      imageCredit: "Auckland Council",
      imageLicence: null,
      lastVerified: null,
      verified: { facts: true, story: false, artist: false, images: false }
    }
  },
  {
    id: "kaitaka",
    category: "Public Artwork",
    glyph: "figure",
    title: "A Māori Figure in a Kaitaka Cloak",
    short: "Figure in a Kaitaka Cloak",
    area: "Te Komititanga",
    artist: "Molly Macalister",
    artistId: "molly-macalister",
    year: "1964–1966",
    medium: "Bronze on stone base",
    dimensions: "H 3225 mm",
    place: "Te Komititanga, Lower Queen Street",
    access: "Open 24 hours",
    coords: [174.767083, -36.843333],
    record: "PTRN-AKL-0002",
    photos: [0, 2, 1],
    custody: [
      { when: "1966", what: "Made by Molly Macalister" },
      { when: "Today", what: "Auckland Council Art Collection" }
    ],
    story: [
      "At the foot of Queen Street, a bronze figure stands wrapped in a kaitaka: a finely woven flax cloak with a tāniko border.",
      "Molly Macalister's figure has looked out over the harbour end of the city for more than half a century. Today it stands in Te Komititanga, the square outside Britomart."
    ],
    provenance: {
      source: "Auckland Council Art Collection",
      sourceId: "3297",
      sourceUrl: "https://www.aucklandpublicart.com/artworks/3297",
      imageCredit: "Auckland Council",
      imageLicence: null,
      lastVerified: null,
      verified: { facts: true, story: false, artist: false, images: false }
    }
  }
];

const ARTISTS = {
  "selwyn-muru": {
    name: "Selwyn Muru", initials: "SM",
    meta: "Te Aupōuri, Ngāti Kurī · Painter, sculptor, writer",
    bio: "Painter, sculptor, writer and broadcaster whose work across six decades has carried te reo and Māori history into public life.",
    works: [{ id: "waharoa", title: "Waharoa", note: "1990 · Aotea Square", onMap: true }]
  },
  "michael-parekowhai": {
    name: "Michael Parekōwhai", initials: "MP",
    meta: "Ngāriki Rotoānga, Ngāti Whakarongo · Sculptor",
    bio: "Sculptor whose work plays with history, ownership and the objects of everyday New Zealand life. Represented New Zealand at the 2011 Venice Biennale.",
    works: [
      { id: "lighthouse", title: "The Lighthouse / Tū Whenua-a-Kura", note: "2017 · Queens Wharf", onMap: true },
      { id: null, title: "On first looking into Chapman's Homer", note: "2011 · Venice Biennale" }
    ]
  },
  "graham-tipene": {
    name: "Graham Tipene", initials: "GT",
    meta: "Ngāti Whātua · Artist, tā moko, design",
    bio: "Artist whose work, from tā moko to large public commissions, carries mana whenua stories into Auckland's city centre.",
    works: [{ id: "waimahara", title: "Waimahara", note: "2024 · Myers Park Underpass", onMap: true }]
  },
  "catherine-griffiths": {
    name: "Catherine Griffiths", initials: "CG",
    meta: "Typographer, designer, artist",
    bio: "Typographic designer and artist who works with letters at the scale of streets and buildings.",
    works: [{ id: "light-weight-o", title: "Light Weight O", note: "2018 · O'Connell Street", onMap: true }]
  },
  "fred-graham": {
    name: "Fred Graham", initials: "FG",
    meta: "Ngāti Korokī Kahukura · Sculptor",
    bio: "Sculptor and teacher, one of the founding figures of contemporary Māori art, whose steel and stone works stand across Aotearoa.",
    works: [{ id: "resting-waka", title: "Te Waka Taumata o Horotiu (Resting Waka)", note: "2008 · Queen Street", onMap: true }]
  },
  "molly-macalister": {
    name: "Molly Macalister", initials: "MM",
    meta: "Sculptor · 1920–1979",
    bio: "One of New Zealand's leading modernist sculptors, working in bronze, wood and stone.",
    works: [{ id: "kaitaka", title: "A Māori Figure in a Kaitaka Cloak", note: "1964–1966 · Te Komititanga", onMap: true }]
  }
};

/* Suggested destinations. `options` are the artworks offered along the way, in walking
   order; `picked` are the ones selected to begin with. The user can change either. */
const DESTS = [
  { id: "queens-wharf", name: "Queens Wharf", sub: "Wharf · Quay St", icon: "boat", color: "#30b0c7", coords: [174.76810, -36.84275],
    options: ["waimahara", "waharoa", "light-weight-o", "resting-waka", "kaitaka", "lighthouse"], picked: ["waharoa", "kaitaka", "lighthouse"] },
  { id: "britomart", name: "Britomart", sub: "Train Station · Lower Queen St", icon: "tram", color: "#0a84ff", coords: [174.76770, -36.84450],
    options: ["waimahara", "waharoa", "light-weight-o", "resting-waka", "kaitaka"], picked: ["waharoa", "resting-waka"] },
  { id: "art-gallery", name: "Auckland Art Gallery", sub: "Art Museum · Wellesley St East", icon: "columns", color: "#e0407b", coords: [174.76630, -36.85100],
    options: ["waimahara", "waharoa"], picked: ["waharoa"] }
];
