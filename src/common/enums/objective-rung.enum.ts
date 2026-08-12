/**
 * The objective hierarchy ladder (AOP-1234 / AOP-6922).
 *
 * A managed Tier's set of organizational levels — not its primary key — decides
 * where its objectives sit in the hierarchy. This enum is that position: a
 * small, dense ordinal so "is this parent above me?" is a rung comparison.
 *
 * **Never compare `assessment_level` ids to establish hierarchy.** The legacy
 * objective tier ids happen to be ordered (Tier 1 = 5, Tier 2 = 6,
 * Tier 2.5 = 7), so `parentTierId >= ownTierId` worked by accident. Any
 * admin-created tier gets an id >= 8, which would make a new Division-level
 * tier compare as *below* a Reporting-Department tier and silently invert the
 * guard. Compare rungs.
 *
 * Shared vocabulary: consumed by both the objective module (hierarchy
 * validation) and the assessment-level module (`ObjectiveTierResolver`), so it
 * lives in `common/` rather than in either module.
 */
export enum EObjectiveRung {
  /** Top of the ladder — a Cluster objective has no parent. Legacy: Tier 1. */
  CLUSTER = 1,
  /**
   * Division objectives and Standalone-Department objectives share one rung:
   * both report directly to a Cluster. Legacy: Tier 2.
   */
  DIVISION_OR_STANDALONE_DEPARTMENT = 2,
  /**
   * A Department that reports to a Division. Legacy: Tier 2.5.
   */
  REPORTING_DEPARTMENT = 3,
}
