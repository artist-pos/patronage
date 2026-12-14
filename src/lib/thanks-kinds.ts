// Safe for client components: no server imports.

/** The three ways into the arts a thanks can be filed under (same as the account types). */
export type ThanksKind = "artist" | "patron" | "partner";

export const THANKS_KINDS: { value: ThanksKind; label: string; group: string; line: string; examples: string }[] = [
  {
    value: "artist",
    label: "Artist",
    group: "Artists",
    line: "Makes art",
    examples: "Artists, designers, makers, photographers, writers, musicians: anyone who made part of the work or shaped how it was made.",
  },
  {
    value: "patron",
    label: "Patron",
    group: "Patrons",
    line: "Supports art",
    examples: "People and organisations who collect, commission, buy or fund work. A company commissioning a one-off piece is a patron.",
  },
  {
    value: "partner",
    label: "Partner",
    group: "Partners",
    line: "Works with artists",
    examples: "Organisations and people who make more art possible: running open calls, fabricating, installing, hosting a residency or a programme. They don\u2019t need to have worked with artists before.",
  },
];

export const isThanksKind = (v: unknown): v is ThanksKind => v === "artist" || v === "patron" || v === "partner";
