import { departmentMapper } from './department.mapper';
import { Department } from '../database/models/department.model';
import { DEPARTMENT_DELETE_BLOCK_REASON } from '../../modules/department/constants/constants';

/**
 * AOP-7082 AC 13 — the `canDelete` / `deleteBlockReason` hint. The order of the
 * checks must mirror `DepartmentService.deleteById`, so a blocked delete and the
 * flag always name the same reason. Mirror of `division.mapper.spec.ts`.
 */
describe('departmentMapper — delete eligibility (AOP-7082)', () => {
  /** A row shaped the way the mapper consumes it (post `get({plain:true})`). */
  const row = (overrides: Record<string, unknown> = {}) => {
    const plain = {
      id: 1,
      shortName: 'DEPT',
      isArchived: false,
      hasAnOpPlan: false,
      units: [],
      objectives: [],
      roleAssignments: [],
      ...overrides,
    };
    return { get: () => plain } as unknown as Department;
  };

  const mapOne = (overrides: Record<string, unknown> = {}) =>
    departmentMapper([row(overrides)])[0];

  it('resolves department delete block reasons in guard order', () => {
    // Every guard input set at once. `deleteById` checks archived → assigned
    // users → units → own plans → predecessor plans, so peeling the winner off
    // one at a time must walk that exact sequence.
    const all = {
      isArchived: true,
      roleAssignments: [{ userRole: null }],
      units: [{ id: 9 }],
      hasAnOpPlan: true,
      convertedFromDivision: { id: 42, hasAnOpPlan: true },
    };

    expect(mapOne(all).deleteBlockReason).toBe(
      DEPARTMENT_DELETE_BLOCK_REASON.ALREADY_ARCHIVED,
    );
    expect(mapOne({ ...all, isArchived: false }).deleteBlockReason).toBe(
      DEPARTMENT_DELETE_BLOCK_REASON.HAS_ASSIGNED_USERS,
    );
    expect(
      mapOne({ ...all, isArchived: false, roleAssignments: [] })
        .deleteBlockReason,
    ).toBe(DEPARTMENT_DELETE_BLOCK_REASON.HAS_ASSOCIATIONS);
    expect(
      mapOne({
        ...all,
        isArchived: false,
        roleAssignments: [],
        units: [],
      }).deleteBlockReason,
    ).toBe(DEPARTMENT_DELETE_BLOCK_REASON.HAS_OWN_OP_PLANS);
    expect(
      mapOne({
        ...all,
        isArchived: false,
        roleAssignments: [],
        units: [],
        hasAnOpPlan: false,
      }).deleteBlockReason,
    ).toBe(DEPARTMENT_DELETE_BLOCK_REASON.PREDECESSOR_HAS_OP_PLANS);
  });

  it('flags a downgraded department whose predecessor division owns plans', () => {
    const result = mapOne({
      convertedFromDivision: { id: 42, hasAnOpPlan: true },
    });

    expect(result.canDelete).toBe(false);
    expect(result.deleteBlockReason).toBe(
      DEPARTMENT_DELETE_BLOCK_REASON.PREDECESSOR_HAS_OP_PLANS,
    );
  });

  it('allows deleting a downgraded department whose predecessor never planned', () => {
    const result = mapOne({
      convertedFromDivision: { id: 42, hasAnOpPlan: false },
    });

    expect(result.canDelete).toBe(true);
    expect(result.deleteBlockReason).toBeUndefined();
  });

  it('allows deleting a clean manually-created department', () => {
    const result = mapOne();

    expect(result.canDelete).toBe(true);
    expect(result.deleteBlockReason).toBeUndefined();
  });

  /**
   * `convertedToDivisionId` is written by the *promotion* and is NULL on a
   * downgrade successor, so the guard must read the reverse association. A row
   * that carries the column but no association is a promoted department's own
   * archived row — it is blocked by `ALREADY_ARCHIVED`, not by the predecessor
   * check. This pins that the mapper never confuses the two directions.
   */
  it('does not infer a predecessor from convertedToDivisionId', () => {
    const result = mapOne({ convertedToDivisionId: 7 });

    expect(result.canDelete).toBe(true);
  });

  /**
   * The no-assignments branch is a separate early `return` in the mapper, so the
   * eligibility spread has to be wired into both paths — a regression there
   * would drop `canDelete` from every row with no assigned users.
   */
  it('reports eligibility on the no-assignments branch too', () => {
    const withAssignment = mapOne({
      roleAssignments: [{ userRole: null }],
    });
    const withoutAssignment = mapOne();

    expect(withAssignment.canDelete).toBe(false);
    expect(withoutAssignment.canDelete).toBe(true);
    expect('canDelete' in withoutAssignment).toBe(true);
  });

  /**
   * `deleteById` blocks on ANY assignment for the entity, while
   * `assignmentsOnUserLevelCount` counts only the three rendered roles. The
   * flag must follow the guard, so an assignment in some other role still
   * blocks even though the rendered count is 0.
   */
  it('blocks on an assignment the rendered count ignores', () => {
    const result = mapOne({
      roleAssignments: [{ userRole: { role: 'Platform Admin', user: null } }],
    });

    expect(result.assignmentsOnUserLevelCount).toBe(0);
    expect(result.canDelete).toBe(false);
    expect(result.deleteBlockReason).toBe(
      DEPARTMENT_DELETE_BLOCK_REASON.HAS_ASSIGNED_USERS,
    );
  });
});
