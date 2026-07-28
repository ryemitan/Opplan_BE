import {
  resolveDashboardOrgIds,
  collectDashboardDepartmentIds,
} from './dashboard-org-ids.util';
import { EOperationPlanEntityType } from '../../../common/enums/operation-plan.enum';

describe('resolveDashboardOrgIds', () => {
  // department 706 belongs to division 353 (BI repro AOP-6797)
  const map = new Map<number, number>([[706, 353]]);

  it('DEPARTMENT row fills division_id from the department→division map', () => {
    expect(
      resolveDashboardOrgIds(
        EOperationPlanEntityType.DEPARTMENT,
        706,
        706,
        map,
      ),
    ).toEqual({ departmentId: 706, divisionId: 353 });
  });

  it('DEPARTMENT row uses entityId when rowDepartmentId is null', () => {
    // A DEPARTMENT plan whose row carries no explicit department falls back to
    // the plan's entity_id, and still resolves the parent division.
    expect(
      resolveDashboardOrgIds(
        EOperationPlanEntityType.DEPARTMENT,
        706,
        null,
        map,
      ),
    ).toEqual({ departmentId: 706, divisionId: 353 });
  });

  it('missing department in map leaves divisionId undefined', () => {
    expect(
      resolveDashboardOrgIds(
        EOperationPlanEntityType.DEPARTMENT,
        999,
        999,
        map,
      ),
    ).toEqual({ departmentId: 999, divisionId: undefined });
  });

  it('DIVISION row keeps entity_id as division and does not invent a department', () => {
    // division-level row (no department) → department stays undefined
    expect(
      resolveDashboardOrgIds(EOperationPlanEntityType.DIVISION, 353, null, map),
    ).toEqual({ divisionId: 353, departmentId: undefined });
    // division row that does carry a department keeps both
    expect(
      resolveDashboardOrgIds(EOperationPlanEntityType.DIVISION, 353, 706, map),
    ).toEqual({ divisionId: 353, departmentId: 706 });
  });

  it('SUBSIDIARY row leaves both ids unset', () => {
    expect(
      resolveDashboardOrgIds(
        EOperationPlanEntityType.SUBSIDIARY,
        12,
        undefined,
        map,
      ),
    ).toEqual({});
  });
});

describe('collectDashboardDepartmentIds', () => {
  it('collects distinct department ids only from DEPARTMENT rows, falling back to entity_id', () => {
    const rows = [
      // DEPARTMENT with explicit department → 706
      {
        entity_type: EOperationPlanEntityType.DEPARTMENT,
        entity_id: 700,
        department_id: 706,
      },
      // DEPARTMENT without department → falls back to entity_id 800
      {
        entity_type: EOperationPlanEntityType.DEPARTMENT,
        entity_id: 800,
        department_id: null,
      },
      // duplicate of 706 → deduped
      {
        entity_type: EOperationPlanEntityType.DEPARTMENT,
        entity_id: 700,
        department_id: 706,
      },
      // DIVISION row → ignored (division rows already carry division_id)
      {
        entity_type: EOperationPlanEntityType.DIVISION,
        entity_id: 353,
        department_id: 706,
      },
      // SUBSIDIARY row → ignored
      {
        entity_type: EOperationPlanEntityType.SUBSIDIARY,
        entity_id: 12,
      },
    ];

    expect(collectDashboardDepartmentIds(rows).sort((a, b) => a - b)).toEqual([
      706, 800,
    ]);
  });

  it('returns an empty array when there are no department-scoped rows', () => {
    expect(
      collectDashboardDepartmentIds([
        { entity_type: EOperationPlanEntityType.DIVISION, entity_id: 353 },
      ]),
    ).toEqual([]);
  });
});
