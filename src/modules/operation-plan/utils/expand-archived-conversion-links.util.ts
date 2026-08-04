import { IOPEntityIds } from '@common/interfaces/operation-plan.interface';

/**
 * Conversion-link edges between archived entities and their live successors
 * (AOP-4875). An archived department carries `convertedToDivisionId` (the
 * division it became); an archived division carries `convertedToDepartmentId`.
 * Edges are pre-fetched by the caller so this stays a pure function.
 */
export interface IConversionLinkEdges {
  /** archived department -> the division it was converted into */
  departmentToDivision: Array<{ departmentId: number; divisionId: number }>;
  /** archived division -> the department it was converted into */
  divisionToDepartment: Array<{ divisionId: number; departmentId: number }>;
}

/**
 * Expands a user's permitted OP entity ids along conversion links so history
 * stays visible after a promote/demote (AOP-4875 §2.6). Access to a live
 * successor automatically grants (read-only — enforced separately) access to
 * its archived predecessor's plans, and vice versa:
 *
 *   departmentIds += archived departments WHERE convertedToDivisionId   ∈ divisionIds
 *   divisionIds   += archived divisions   WHERE convertedToDepartmentId ∈ departmentIds
 *
 * Iterated to a fixpoint so a full dept→div→dept round-trip resolves in one
 * call. Pure and idempotent: re-running on an already-expanded set is a no-op
 * (guards against the double-apply the plan calls out). `subsidiaryIds` pass
 * through untouched — subsidiaries have no conversion flow.
 */
export const expandArchivedConversionLinks = (
  ids: IOPEntityIds,
  edges: IConversionLinkEdges,
): IOPEntityIds => {
  const departmentIds = new Set(ids.departmentIds);
  const divisionIds = new Set(ids.divisionIds);

  let changed = true;
  while (changed) {
    changed = false;

    for (const { departmentId, divisionId } of edges.departmentToDivision) {
      if (divisionIds.has(divisionId) && !departmentIds.has(departmentId)) {
        departmentIds.add(departmentId);
        changed = true;
      }
    }

    for (const { divisionId, departmentId } of edges.divisionToDepartment) {
      if (departmentIds.has(departmentId) && !divisionIds.has(divisionId)) {
        divisionIds.add(divisionId);
        changed = true;
      }
    }
  }

  return {
    departmentIds: [...departmentIds],
    divisionIds: [...divisionIds],
    subsidiaryIds: ids.subsidiaryIds,
  };
};
