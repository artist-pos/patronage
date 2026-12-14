type SidebarItem = { id: string; label: string; href: string };

// ── All possible sections ────────────────────────────────────────────────────

const ALL_PRIMARY: SidebarItem[] = [
  { id: "home",          label: "Home",              href: "/studio" },
  { id: "works",         label: "My Work",           href: "/studio/works" },
  { id: "opportunities", label: "Opportunities",     href: "/studio/opportunities" },
  { id: "feed",          label: "Studio Feed",       href: "/studio/feed" },
  { id: "messages",      label: "Messages",          href: "/messages" },
  { id: "collection",    label: "Collection",        href: "/dashboard/collection" },
  { id: "calls",         label: "Open Calls",        href: "/dashboard" },
  { id: "roster",        label: "Your Artists",      href: "/partner/roster" },
  { id: "qr-codes",      label: "QR Codes",          href: "/studio/qr-codes" },
];

const ALL_SECONDARY: SidebarItem[] = [
  { id: "profile",       label: "Profile & CV",       href: "/studio/profile" },
  { id: "provenance",    label: "Provenance",          href: "/studio/provenance" },
  { id: "support",       label: "Supporters",          href: "/studio/support" },
  { id: "exhibitions",   label: "Online Exhibitions",  href: "/studio/exhibitions" },
  { id: "my-support",    label: "My Support",          href: "/dashboard?tab=subscriptions" },
  { id: "for-sale",      label: "For sale",            href: "/studio/for-sale" },
  { id: "earnings",      label: "Earnings & Payouts",  href: "/studio/earnings" },
  { id: "list-opp",      label: "List an Opportunity", href: "/list-an-opportunity" },
  { id: "account",       label: "Account",             href: "/studio/account" },
  { id: "thanks",        label: "Thanks",              href: "/studio/thanks" },
];

// ── Role-based filtering ─────────────────────────────────────────────────────

const ARTIST_PRIMARY  = ["home", "works", "opportunities", "feed", "messages", "collection", "qr-codes"];
const ARTIST_SECONDARY = ["profile", "provenance", "support", "exhibitions", "for-sale", "earnings", "thanks", "account"];

const PATRON_PRIMARY  = ["home", "opportunities", "messages", "collection"];
const PATRON_SECONDARY = ["my-support", "thanks", "account"];

const PARTNER_PRIMARY  = ["home", "roster", "messages"];
const PARTNER_SECONDARY = ["list-opp", "thanks", "account"];

const OWNER_PRIMARY = [...ARTIST_PRIMARY, "calls", "roster"];
const OWNER_SECONDARY = [...ARTIST_SECONDARY, "my-support", "list-opp"];

function filterSections(items: SidebarItem[], ids: string[]): SidebarItem[] {
  return ids.map((id) => items.find((s) => s.id === id)).filter(Boolean) as SidebarItem[];
}

export function getSections(role: string): { primary: SidebarItem[]; secondary: SidebarItem[] } {
  switch (role) {
    case "owner":
    case "admin":
      return {
        primary: filterSections(ALL_PRIMARY, OWNER_PRIMARY),
        secondary: filterSections(ALL_SECONDARY, OWNER_SECONDARY),
      };
    case "artist":
      return {
        primary: filterSections(ALL_PRIMARY, ARTIST_PRIMARY),
        secondary: filterSections(ALL_SECONDARY, ARTIST_SECONDARY),
      };
    case "patron":
      return {
        primary: filterSections(ALL_PRIMARY, PATRON_PRIMARY),
        secondary: filterSections(ALL_SECONDARY, PATRON_SECONDARY),
      };
    case "partner":
      return {
        primary: filterSections(ALL_PRIMARY, PARTNER_PRIMARY),
        secondary: filterSections(ALL_SECONDARY, PARTNER_SECONDARY),
      };
    default:
      return {
        primary: filterSections(ALL_PRIMARY, PATRON_PRIMARY),
        secondary: filterSections(ALL_SECONDARY, PATRON_SECONDARY),
      };
  }
}

// ── Board groups: the same sections, grouped and named as on the Studio board.

const GROUPS: { h: string; ids: string[] }[] = [
  { h: "Studio",       ids: ["home", "works", "feed", "exhibitions"] },
  { h: "Find",         ids: ["opportunities"] },
  { h: "People",       ids: ["messages", "support", "my-support", "thanks", "collection"] },
  { h: "Organisation", ids: ["calls", "roster", "list-opp"] },
  { h: "Selling",      ids: ["for-sale", "earnings", "provenance", "qr-codes"] },
  { h: "You",          ids: ["profile", "account"] },
];

const BOARD_LABELS: Record<string, string> = {
  works: "Portfolio",
  feed: "Updates and projects",
  exhibitions: "Online exhibitions",
  calls: "Open calls",
  roster: "Your artists",
  "list-opp": "List an opportunity",
  "my-support": "My support",
  earnings: "Earnings and payouts",
  "qr-codes": "QR codes",
  profile: "Profile and CV",
};

export function getGroups(role: string): { h: string; items: SidebarItem[] }[] {
  const { primary, secondary } = getSections(role);
  const allowed = new Map([...primary, ...secondary].map((s) => [s.id, s]));
  return GROUPS.map((g) => ({
    h: g.h,
    items: g.ids
      .filter((id) => allowed.has(id))
      .map((id) => ({ ...allowed.get(id)!, label: BOARD_LABELS[id] ?? allowed.get(id)!.label })),
  })).filter((g) => g.items.length > 0);
}

// ── Legacy exports (used by StudioNav and redirect handler) ──────────────────

export const PRIMARY_SECTIONS = ALL_PRIMARY;
export const SECONDARY_SECTIONS = ALL_SECONDARY;
export const SIDEBAR_SECTIONS = [...ALL_PRIMARY, ...ALL_SECONDARY];

export type Section = string;
export const VALID_SECTIONS = SIDEBAR_SECTIONS.map((s) => s.id);

export const LEGACY_SECTION_ALIASES: Record<string, string> = {
  "profile-cv":    "profile",
  "support-tiers": "support",
  campaigns:       "qr-codes",
  rooms:           "exhibitions",
  profile:         "profile",
  cv:              "profile",
  portfolio:       "works",
  available:       "works",
  sold:            "works",
  updates:         "feed",
  projects:        "feed",
  support:         "support",
  confirmations:   "works",
  works:           "works",
  commerce:        "support",
  analytics:       "home",
};

export function sectionFromPathname(pathname: string): string {
  const clean = pathname.replace(/\/$/, "") || "/studio";

  if (clean === "/studio") return "home";

  const match = clean.match(/^\/studio\/([^/]+)/);
  if (!match) {
    // Handle non-studio paths that appear in the unified sidebar
    if (clean.startsWith("/dashboard/collection")) return "collection";
    if (clean.startsWith("/dashboard")) return "my-support";
    if (clean.startsWith("/partner/roster")) return "roster";
    if (
      clean.startsWith("/opportunities") ||
      clean.startsWith("/dashboard") ||
      clean.startsWith("/partner/opportunities")
    ) return "calls";
    if (clean === "/messages" || clean.startsWith("/messages/")) return "messages";
    return "home";
  }

  const segment = match[1];

  const segmentToSection: Record<string, string> = {
    works:                "works",
    artworks:             "works",
    series:               "works",
    "pending-confirmations": "works",
    "for-sale":           "for-sale",
    feed:                 "feed",
    opportunities:        "opportunities",
    "qr-codes":           "qr-codes",
    profile:              "profile",
    provenance:           "provenance",
    "provenance-settings": "provenance",
    support:              "support",
    exhibitions:          "exhibitions",
    collection:           "collection",
    earnings:             "earnings",
    analytics:            "home",
    account:              "account",
    connect:              "earnings",
    thanks:               "thanks",
  };

  return segmentToSection[segment] ?? "home";
}
