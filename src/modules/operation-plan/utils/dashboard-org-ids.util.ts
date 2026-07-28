import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

/**
 * Resolves the `department_id` / `division_id` a dashboard row (steps, items or
 * objectives) is stamped with, from the plan's scope and the row's own
 * department (the flatten's root-department id).
 *
 * Why this exists (AOP-6797 follow-up): the three dashboard collectors mapped
 * these two columns with an inline `if (DIVISION) … else if (DEPARTMENT) …`
 * block that set `division_id` ONLY for division-scoped plans. A
 * department-scoped row therefore carried `department_id` but a NULL
 * `division_id`, even though `department → division` is a fixed FK — so every
 * downstream BI table (`ex_/md_/hd_/stu_`, which read these columns verbatim
 * from `dashboard_data`) inherited the gap and `WHERE department_id = X AND
 * division_id = Y` matched nothing. This fills the parent division for
 * department rows from the org tree, and is otherwise behaviour-preserving:
 *
 * - DIVISION   → `division_id = entityId`; `department_id = the row's own
 *                department` (unchanged — division-level rows carry no
 *                department and stay `undefined`).
 * - DEPARTMENT → `department_id = the row's own department, falling back to
 *                entityId`; `division_id = that department's parent division`
 *                (the fix; `undefined` if the department isn't in the map).
 * - otherwise (SUBSIDIARY) → both left unset, exactly as before.
 */
export const resolveDashboardOrgIds = (
  entityType: string | undefined,
  entityId: number | undefined,
  rowDepartmentId: number | null | undefined,
  deptDivisionMap: ReadonlyMap<number, number>,
): { departmentId?: number; divisionId?: number } => {
  if (entityType === EOperationPlanEntityType.DIVISION) {
    return {
      divisionId: entityId,
      departmentId: rowDepartmentId ?? undefined,
    };
  }

  if (entityType === EOperationPlanEntityType.DEPARTMENT) {
    const departmentId = rowDepartmentId || entityId;
    return {
      departmentId: departmentId ?? undefined,
      divisionId:
        departmentId != null ? deptDivisionMap.get(departmentId) : undefined,
    };
  }

  return {};
};

/**
 * Distinct department ids referenced by the department-scoped rows in the
 * collected dashboard datasets — the keys to look up parent divisions for.
 * A department row's id is its own department, falling back to the plan's
 * `entity_id` (a DEPARTMENT plan whose rows carry no explicit department).
 */
export const collectDashboardDepartmentIds = (
  rows: {
    entity_type?: string;
    entity_id?: number;
    department_id?: number | null;
  }[],
): number[] => {
  const ids = new Set<number>();
  for (const row of rows) {
    if (row.entity_type === EOperationPlanEntityType.DEPARTMENT) {
      const id = row.department_id || row.entity_id;
      if (typeof id === 'number') {
        ids.add(id);
      }
    }
  }
  return [...ids];
};
