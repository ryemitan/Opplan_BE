import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';

/**
 * Pure org-level → objective-hierarchy math (AOP-1234 / AOP-6922).
 *
 * Dependency-free on purpose: no Nest, no DB, no module imports. It is shared by
 * the objective module (hierarchy validation) and the assessment-level module
 * (`ObjectiveTierResolver`), so keeping it inert is what stops those two from
 * forming a dependency cycle.
 */

/** Which rung each organizational level contributes. `unit` contributes none. */
const RUNG_BY_ORG_LEVEL: Readonly<
  Partial<Record<EOrganizationalLevel, EObjectiveRung>>
> = {
  [EOrganizationalLevel.CLUSTER]: EObjectiveRung.CLUSTER,
  [EOrganizationalLevel.DIVISION]:
    EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
  [EOrganizationalLevel.STANDALONE_DEPARTMENT]:
    EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
  [EOrganizationalLevel.REPORTING_DEPARTMENT]:
    EObjectiveRung.REPORTING_DEPARTMENT,
  // EOrganizationalLevel.UNIT is intentionally absent — a Unit tier is
  // OP-authoring-only and never appears in the objective hierarchy.
};

/**
 * The rung an objective's parent must sit at. Declared as data rather than
 * `rung - 1` arithmetic so inserting a future rung can't silently yield a
 * wrong-but-valid parent (TypeScript would not catch it: a plain `number`
 * assigns to a numeric enum unchecked).
 */
const PARENT_RUNG_BY_RUNG: Readonly<
  Record<EObjectiveRung, EObjectiveRung | null>
> = {
  [EObjectiveRung.CLUSTER]: null,
  [EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT]: EObjectiveRung.CLUSTER,
  [EObjectiveRung.REPORTING_DEPARTMENT]:
    EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
};

/**
 * The rung a tier's organizational-level set maps to, or `null` when the tier
 * cannot carry objectives.
 *
 * The design permits only these sets: `{cluster}`, `{division}`,
 * `{standalone_department}`, `{division, standalone_department}`,
 * `{reporting_department}`, `{unit}`. Every permitted set resolves to exactly
 * one rung — `{division, standalone_department}` collapses because both levels
 * sit on the same rung — which is why this returns one rung rather than a set.
 *
 * **Fails closed.** A set that maps to no rung (empty, or Unit-only) *or* to
 * more than one rung (data violating the combination rules, which story phases
 * 5/7 validate on write) returns `null`, making the tier non-objective-usable
 * so callers reject it. The alternative — picking one of the candidate rungs —
 * would silently grant the *more permissive* hierarchy to invalid data.
 */
export function orgLevelsToRung(
  levels: EOrganizationalLevel[],
): EObjectiveRung | null {
  const rungs = new Set(
    (levels ?? [])
      .map((level) => RUNG_BY_ORG_LEVEL[level])
      .filter((rung): rung is EObjectiveRung => rung !== undefined),
  );

  if (rungs.size !== 1) {
    return null;
  }

  return [...rungs][0];
}

/**
 * The rung an objective's parent must sit at, or `null` when the rung is the
 * top of the ladder (Cluster objectives have no parent).
 */
export function parentRungFor(rung: EObjectiveRung): EObjectiveRung | null {
  return PARENT_RUNG_BY_RUNG[rung] ?? null;
}

/**
 * Whether a create/update payload's org-entity fields are valid for this rung —
 * the generic replacement for the old `IsTier2Valid` class-validator decorator.
 *
 * At the Division/Standalone-Department rung an objective belongs to *either* a
 * Division *or* a Department, never both and never neither (the tier alone
 * can't disambiguate, because that rung covers both org levels). Cluster
 * objectives take neither; Reporting-Department objectives take a department.
 */
export function isValidOrgEntityShapeForRung(
  rung: EObjectiveRung,
  hasDivisionId: boolean,
  hasDepartmentId: boolean,
): boolean {
  switch (rung) {
    case EObjectiveRung.CLUSTER:
      return !hasDivisionId && !hasDepartmentId;
    case EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT:
      // Exactly one of the two.
      return hasDivisionId !== hasDepartmentId;
    case EObjectiveRung.REPORTING_DEPARTMENT:
      return hasDepartmentId && !hasDivisionId;
    default:
      return false;
  }
}

/**
 * Whether a parent objective must belong to the child's own division.
 *
 * True only at the Reporting-Department rung: such a department reports to a
 * Division, and its objectives may only parent to that Division's objectives.
 */
export function parentMustBeInOwnDivision(rung: EObjectiveRung): boolean {
  return rung === EObjectiveRung.REPORTING_DEPARTMENT;
}
