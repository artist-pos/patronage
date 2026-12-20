// Public art display helpers. Safe for client components: no server imports.

export type PublicArtStatusValue =
  | "installed" | "partly-visible" | "in-progress" | "covered" | "relocated" | "removed" | "in-storage"
  | "destroyed" | "lost" | "private";

/** Statuses where the work can't be seen where it was. Drawn as hollow dots. */
const GONE = new Set<PublicArtStatusValue>(["covered", "relocated", "removed", "in-storage", "destroyed", "lost", "private"]);
export const isGone = (s: string) => GONE.has(s as PublicArtStatusValue);

const STATUS_LABEL: Record<PublicArtStatusValue, string> = {
  installed: "Installed",
  "partly-visible": "Partly visible",
  "in-progress": "In progress",
  covered: "Covered",
  relocated: "Moved",
  removed: "Removed",
  "in-storage": "In storage",
  destroyed: "Destroyed",
  lost: "Lost",
  private: "On private land",
};

/**
 * What to say about where a work is. Most sources record no status, so "installed" often means only
 * "not known to be gone": say nothing then rather than promise it is there.
 */
export function statusText(status: string, recorded: boolean): string | null {
  if (status === "installed" && !recorded) return null;
  return STATUS_LABEL[status as PublicArtStatusValue] ?? null;
}

export function yearText(start: number | null, end: number | null, circa: boolean): string | null {
  if (start == null && end == null) return null;
  const fmt = (y: number) => (y < 0 ? `${-y} BCE` : String(y));
  const s = start ?? end!;
  const e = end ?? start!;
  const body = s === e ? fmt(s) : `${fmt(s)}–${fmt(e)}`;
  return circa ? `c. ${body}` : body;
}

/** Metres between two points (equirectangular; fine at walking distances). */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const x = (b.lng - a.lng) * 111320 * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  const y = (b.lat - a.lat) * 110540;
  return Math.hypot(x, y);
}

export const walkMinutes = (m: number) => Math.max(1, Math.round(m / 80));

export function distanceText(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

export const nzNumber = (n: number) => n.toLocaleString("en-NZ");

export function publicArtPath(country: string, place: string, work?: string): string {
  return work ? `/public-art/${country}/${place}/${work}` : `/public-art/${country}/${place}`;
}

/** Credits as one line: "Tanya Ashken", "A and B", "A, B and C". */
export function artistLine(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
