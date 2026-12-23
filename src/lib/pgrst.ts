/**
 * Makes user text safe to place inside a PostgREST filter string such as
 * `.or(\`full_name.ilike.%${term}%\`)`.
 *
 * Commas, brackets and dots split or nest conditions in that syntax, so a raw
 * search box could otherwise add its own filters (for example on a column the
 * caller cannot read). Wildcards are stripped so the caller cannot widen the
 * match either. What remains is plain words.
 */
export function pgrstTerm(input: string, maxLength = 80): string {
  return input
    .normalize("NFKC")
    .replace(/[,().:*%\\"'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}
