/**
 * The organizational layer a managed Tier (AOP-6914) sits at — a single value
 * per tier, stored on `tier.organizationalLayer`.
 *
 * Supersedes the earlier multi-valued `EOrganizationalLevel`
 * (`cluster | division | standalone_department | reporting_department | unit`),
 * which a tier carried a *set* of via a `tier_organizational_level` junction,
 * constrained to one of four permitted combinations. Those four permitted
 * combinations are exactly these four layers, so the collapse is
 * behaviour-preserving:
 *
 * | Layer                             | Former org-level set                     |
 * |-----------------------------------|------------------------------------------|
 * | `executive_enterprise`            | `{cluster}`                              |
 * | `function_reporting_to_executive` | `{division}` / `{standalone_department}` / both |
 * | `function_reporting_to_l1`        | `{reporting_department}`                  |
 * | `individual_contributor`          | `{unit}`                                 |
 *
 * `{division, standalone_department}` collapsing into one layer loses nothing:
 * both already shared a single objective rung
 * (`EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT`), and whether an objective
 * belongs to a Division or a Standalone Department is decided by the org entity
 * on the objective itself, never by its tier.
 *
 * The layer drives the tier's objective hierarchy + permission behaviour; see
 * `objective-hierarchy.helper.ts`.
 */
export enum EOrganizationalLayer {
  /** Executive/Enterprise Level (L0) — top of the ladder. Legacy: Tier 1. */
  EXECUTIVE_ENTERPRISE = 'executive_enterprise',
  /** Function Reporting to Executive (L1). Legacy: Tier 2. */
  FUNCTION_REPORTING_TO_EXECUTIVE = 'function_reporting_to_executive',
  /** Function Reporting to L1 Function. Legacy: Tier 2.5. */
  FUNCTION_REPORTING_TO_L1 = 'function_reporting_to_l1',
  /**
   * Individual Contributor. OP-authoring only — never carries objectives, so it
   * is absent from the Objective Tier dropdown (AC-3.1).
   */
  INDIVIDUAL_CONTRIBUTOR = 'individual_contributor',
}
