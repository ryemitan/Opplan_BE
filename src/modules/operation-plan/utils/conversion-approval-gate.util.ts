import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';

/**
 * AOP-4875 P4/P5 — statuses that let an entity be promoted/demoted (OQ-9). A
 * plan for the current or a future year in any OTHER status blocks the
 * conversion until it is sent to one of these. Declared here (not reused from
 * PROGRESS_REPORTING_ALLOWED_STATUSES) to keep the conversion rule independent
 * of progress-reporting semantics even though the two lists match today.
 */
export const CONVERSION_GATE_ALLOWED_STATUSES: EOperationPlanStatus[] = [
  EOperationPlanStatus.CLEARED,
  EOperationPlanStatus.EXECUTIVE_REVIEW,
  EOperationPlanStatus.APPROVED,
];

export interface IConversionGatePlan {
  year: number;
  status: EOperationPlanStatus;
}

/**
 * Returns the plans that block a promote/demote: those for the current year or
 * any future year whose status is not in CONVERSION_GATE_ALLOWED_STATUSES.
 * Past-year plans never block. Pure — the caller supplies `currentYear`.
 */
export function findBlockingConversionPlans(
  plans: IConversionGatePlan[],
  currentYear: number,
): IConversionGatePlan[] {
  return plans.filter(
    (plan) =>
      plan.year >= currentYear &&
      !CONVERSION_GATE_ALLOWED_STATUSES.includes(plan.status),
  );
}
