/**
 * Pure derivation of a tier's capability flags (AOP-1234) from its already-
 * fetched linkage + usage signals. Kept side-effect-free so it can be unit
 * tested directly; the I/O (objective counts, OP-plan tier-id scan) is done in
 * `TierService` and fed in here.
 *
 * Lifecycle rules (from the design's Upstream Contract):
 *  - Edit / Delete: only while the tier is **unlinked** — no linked objective
 *    (any status) and no OP-plan usage (any year).
 *  - Retire: only when **no linked objective is active** (all retired; n/a for a
 *    Unit-only tier that has no objective child) **and** no current/future-year
 *    OP plan uses it.
 *  - A retired tier can't be edited, deleted, or retired again.
 */
export interface TierUsageInput {
  isRetired: boolean;
  /** The tier's op-type `assessment_level` child ids (for OP-usage membership). */
  opChildIds: number[];
  /** How many objectives link to the tier's objective-type child ids (any status). */
  objectiveLinkTotal: number;
  /** How many of those linked objectives are still active (non-retired). */
  objectiveLinkActive: number;
  /** Op-type tier ids used by any OP plan (any planning year). */
  opTierIdsInUseAnyYear: Set<number>;
  /** Op-type tier ids used by current/future-year OP plans only. */
  opTierIdsInUseActiveYear: Set<number>;
}

export interface TierCapabilityFlags {
  canEdit: boolean;
  canDelete: boolean;
  canRetire: boolean;
}

export function computeTierCapabilityFlags(
  input: TierUsageInput,
): TierCapabilityFlags {
  // A retired tier is frozen: it can only be reactivated (a separate action).
  if (input.isRetired) {
    return { canEdit: false, canDelete: false, canRetire: false };
  }

  const usedAnyYear = input.opChildIds.some((id) =>
    input.opTierIdsInUseAnyYear.has(id),
  );
  const usedActiveYear = input.opChildIds.some((id) =>
    input.opTierIdsInUseActiveYear.has(id),
  );

  const unlinked = input.objectiveLinkTotal === 0 && !usedAnyYear;

  return {
    canEdit: unlinked,
    canDelete: unlinked,
    canRetire: input.objectiveLinkActive === 0 && !usedActiveYear,
  };
}
