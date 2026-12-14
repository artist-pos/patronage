/**
 * Usernames: 3–30 characters of a–z, 0–9, hyphen and underscore.
 *
 * normaliseUsername tidies what a phone keyboard or a paste adds without the
 * person meaning to: surrounding spaces, capitals, a leading @, and invisible
 * zero-width characters. usernameProblem then says exactly what's wrong with
 * what's left, quoting it, so an autocorrected "Mr black" is visible as such
 * instead of a bare rule.
 */

export const USERNAME_RE = /^[a-z0-9_-]{3,30}$/;

export function normaliseUsername(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
}

/** Null when the (already normalised) username is fine, else a plain explanation. */
export function usernameProblem(u: string): string | null {
  if (!u) return "Choose a username.";
  if (USERNAME_RE.test(u)) return null;
  if (u.length < 3) return `“${u}” is too short. Usernames need at least 3 characters.`;
  if (u.length > 30) return `“${u}” is ${u.length} characters. Usernames can be up to 30.`;
  if (/\s/.test(u)) {
    const fix = suggestUsername(u);
    return `“${u}” has a space in it, which usernames can’t have. Your keyboard may have added it.${fix ? ` Try “${fix}”.` : ""}`;
  }
  const bad = [...new Set([...u].filter((c) => !/[a-z0-9_-]/.test(c)))];
  const shown = bad.map((c) => `“${c}”`).join(", ");
  const fix = suggestUsername(u);
  return `“${u}” has ${bad.length === 1 ? "a character" : "characters"} usernames can’t use: ${shown}.${fix ? ` Try “${fix}”.` : " Use letters, numbers, hyphens and underscores."}`;
}

/** The nearest valid username: accents and ligatures spelt out (æ → ae, ā → a), anything else dropped. */
export function suggestUsername(u: string): string | null {
  const s = u
    .replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/ø/g, "o").replace(/ß/g, "ss").replace(/ð/g, "d").replace(/þ/g, "th")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s.]+/g, "")
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 30);
  return USERNAME_RE.test(s) && s !== u ? s : null;
}
