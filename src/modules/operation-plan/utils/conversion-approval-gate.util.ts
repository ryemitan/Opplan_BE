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
 * Returns the plans that block a promote/demote: those whose status is not in
 * CONVERSION_GATE_ALLOWED_STATUSES. Pure — the caller supplies `currentYear`.
 *
 * `includePastYears` (AOP-6910 AC 2.b/3.a) widens the scan to **every** year:
 * a department with any own OP plan in a pre-Cleared status blocks the upgrade,
 * however old. It defaults to `false` so the original current-or-future rule —
 * and with it the P5 demotion gate (AOP-6754) — is untouched.
 */
/**
 * Groups the batched `(entityId, year, status)` rows by entity so a caller can
 * run `findBlockingConversionPlans` per row from a single query. Entities with
 * no plans are simply absent — callers default to `[]` (AOP-6910 AC 3.a).
 */
export function groupConversionGatePlansByEntity(
  rows: Array<IConversionGatePlan & { entityId: number }>,
): Map<number, IConversionGatePlan[]> {
  const byEntity = new Map<number, IConversionGatePlan[]>();

  for (const { entityId, year, status } of rows) {
    const existing = byEntity.get(entityId);
    if (existing) {
      existing.push({ year, status });
    } else {
      byEntity.set(entityId, [{ year, status }]);
    }
  }

  return byEntity;
}

export function findBlockingConversionPlans(
  plans: IConversionGatePlan[],
  currentYear: number,
  includePastYears = false,
): IConversionGatePlan[] {
  return plans.filter(
    (plan) =>
      (includePastYears || plan.year >= currentYear) &&
      !CONVERSION_GATE_ALLOWED_STATUSES.includes(plan.status),
  );
}
