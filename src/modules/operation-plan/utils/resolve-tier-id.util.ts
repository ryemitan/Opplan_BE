/**
 * Resolve a rollup row's single managed tier id (AOP-6963) from its
 * `tierTrackingLevel` snapshots.
 *
 * The rollups are moving from four fixed tier booleans to one `tier_id`. This
 * mirrors the existing boolean logic (`tiers.some(t => t.title === …)`): it
 * matches each snapshot's **title** against an op-type `assessment_level.title →
 * tier.id` map and returns the first hit. Title-keyed (not id-keyed) to preserve
 * byte-identical parity with the boolean path; safe against renames because a
 * linked tier cannot be renamed (AOP-1234 Phase 7 guard). If that guard ever
 * loosens, switch to a `snapshot.id → assessment_level.id → tierId` map.
 *
 * Single active tier per record (the OP Section-4 tag is singular), so the first
 * known title wins. Unknown / empty → `null` — the same "no count" outcome the
 * booleans produce for an unrecognised tier.
 */
/**
 * The one field this resolver needs off a `tierTrackingLevel` tag — a minimal
 * structural view of the canonical `TierTrackingLevel` schema
 * (`src/common/database/schemas/tier-tracking-level.schema.ts`, `{ id, title, uid }`).
 */
export interface ITierTrackingSnapshot {
  title?: string;
}

export function resolveTierId(
  snapshots: ITierTrackingSnapshot[] | undefined | null,
  titleToTierId: Map<string, number>,
): number | null {
  if (!snapshots?.length) {
    return null;
  }
  for (const snapshot of snapshots) {
    const tierId = snapshot?.title
      ? titleToTierId.get(snapshot.title)
      : undefined;
    if (tierId != null) {
      return tierId;
    }
  }
  return null;
}

/**
 * Resolve the objective rollup's managed `tier.id` (AOP-6963 Phase 3) from an
 * objective's tier reference — which is an **objective-type
 * `assessment_level.id`** (5/6/7 …) — via an `assessment_level.id → tier.id`
 * map. This lifts the objective rollup onto the same key as the OP-side
 * `tier_id`, closing the OP-vs-objective desync. Unknown / missing → `null`.
 */
export function resolveObjectiveTierId(
  assessmentLevelId: number | null | undefined,
  idToTierId: Map<number, number>,
): number | null {
  if (assessmentLevelId == null) {
    return null;
  }
  return idToTierId.get(assessmentLevelId) ?? null;
}
