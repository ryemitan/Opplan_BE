import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

/**
 * Pure organizational-layer → objective-hierarchy math (AOP-1234 / AOP-6922,
 * reshaped to a single layer per tier by AOP-6914).
 *
 * Dependency-free on purpose: no Nest, no DB, no module imports. It is shared by
 * the objective module (hierarchy validation) and the assessment-level module
 * (`ObjectiveTierResolver`), so keeping it inert is what stops those two from
 * forming a dependency cycle.
 */

/** Which rung each organizational layer sits at. Individual Contributor: none. */
const RUNG_BY_ORG_LAYER: Readonly<
  Partial<Record<EOrganizationalLayer, EObjectiveRung>>
> = {
  [EOrganizationalLayer.EXECUTIVE_ENTERPRISE]: EObjectiveRung.CLUSTER,
  [EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE]:
    EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
  [EOrganizationalLayer.FUNCTION_REPORTING_TO_L1]:
    EObjectiveRung.REPORTING_DEPARTMENT,
  // EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR is intentionally absent — such a
  // tier is OP-authoring-only and never appears in the objective hierarchy.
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
 * The rung a tier's organizational layer sits at, or `null` when the tier
 * cannot carry objectives (Individual Contributor, or an unrecognised value).
 *
 * **Fails closed.** An unmapped layer yields `null`, making the tier
 * non-objective-usable so callers reject it, rather than defaulting to a rung
 * and silently granting the wrong hierarchy.
 */
export function layerToRung(
  layer: EOrganizationalLayer | null | undefined,
): EObjectiveRung | null {
  if (!layer) {
    return null;
  }

  return RUNG_BY_ORG_LAYER[layer] ?? null;
}

/**
 * Whether a tier at this layer carries objectives at all — i.e. whether it gets
 * an `objective`-type `assessment_level` child and appears in the Objective Tier
 * dropdown (AC-3.1). False only for Individual Contributor, which is
 * OP-authoring-only.
 *
 * Defined as "maps to a rung" rather than "is not Individual Contributor" so the
 * two can't drift: a future layer added without a rung is non-objective-usable
 * by construction instead of silently becoming objective-usable.
 */
export function carriesObjectives(
  layer: EOrganizationalLayer | null | undefined,
): boolean {
  return layerToRung(layer) !== null;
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
