/**
 * "All NZ" — a region choice for organisations that work nationally
 * (migration 239). Region selects use ALL_NZ as the option value; saving it
 * sets profiles.is_nationwide and leaves region_id null.
 */
export const ALL_NZ = "all-nz";
export const ALL_NZ_LABEL = "All NZ";

/** The region columns to write for a region select's value. */
export function regionFields(value: string | null | undefined): {
  region_id: string | null;
  is_nationwide: boolean;
} {
  const v = (value ?? "").trim();
  if (v === ALL_NZ) return { region_id: null, is_nationwide: true };
  return { region_id: v || null, is_nationwide: false };
}
