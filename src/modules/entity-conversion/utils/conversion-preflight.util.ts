/**
 * AOP-6910 / AOP-7082 AC 4.a — the earliest planning year the "Missing Operational
 * Plans" pre-conversion check looks back to, in BOTH directions. Pinned by the AC
 * ("every year 2024 → current"), deliberately NOT read from
 * `generalSettings.opYears.earliest` (2023 in the test config): the AC names a
 * fixed floor, and moving the window must not silently change which years the
 * warning covers.
 */
export const CONVERSION_PREFLIGHT_EARLIEST_YEAR = 2024;

/**
 * The years in `CONVERSION_PREFLIGHT_EARLIEST_YEAR..currentYear` (inclusive) that
 * the entity has no OP plan for. Pure — the caller supplies `currentYear` and
 * the years actually present. Ascending; empty when every year is covered.
 *
 * Callers only invoke this for an entity that owns its own plans; a department
 * that contributes to its parent is short-circuited before this point (AC 4.a.iii).
 */
export function computeMissingOpPlanYears(
  presentYears: number[],
  currentYear: number,
): number[] {
  const present = new Set(presentYears.map(Number));
  const missing: number[] = [];

  for (
    let year = CONVERSION_PREFLIGHT_EARLIEST_YEAR;
    year <= currentYear;
    year++
  ) {
    if (!present.has(year)) {
      missing.push(year);
    }
  }

  return missing;
}
