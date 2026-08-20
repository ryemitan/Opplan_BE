import { divisionMapper } from './division.mapper';
import { Division } from '../database/models/division.model';
import { DIVISION_DELETE_BLOCK_REASON } from '../../modules/division/constants/constants';

/**
 * AOP-6910 AC 13 — the `canDelete` / `deleteBlockReason` hint. The order of the
 * checks must mirror `DivisionService.deleteById`, so a blocked delete and the
 * flag always name the same reason.
 */
describe('divisionMapper — delete eligibility (AOP-6910)', () => {
  /** A row shaped the way the mapper consumes it (post `get({plain:true})`). */
  const row = (overrides: Record<string, unknown> = {}) => {
    const plain = {
      id: 1,
      shortName: 'DIV',
      isArchived: false,
      hasAnOpPlan: false,
      departments: [],
      allDepartments: [],
      units: [],
      roleAssignments: [],
      ...overrides,
    };
    return { get: () => plain } as unknown as Division;
  };

  const mapOne = (overrides: Record<string, unknown> = {}) =>
    divisionMapper([row(overrides)])[0];

  it('flags a non-deletable converted division', () => {
    const result = mapOne({
      convertedToDivisionId: 1,
      convertedFromDepartment: { id: 42, hasAnOpPlan: true },
    });

    expect(result.canDelete).toBe(false);
    expect(result.deleteBlockReason).toBe(
      DIVISION_DELETE_BLOCK_REASON.PREDECESSOR_HAS_OP_PLANS,
    );
  });

  it('allows deleting a converted division whose predecessor never planned', () => {
    const result = mapOne({
      convertedToDivisionId: 1,
      convertedFromDepartment: { id: 42, hasAnOpPlan: false },
    });

    expect(result.canDelete).toBe(true);
    expect(result.deleteBlockReason).toBeUndefined();
  });

  it('allows deleting a clean manually-created division', () => {
    expect(mapOne().canDelete).toBe(true);
  });

  it('reports the archived reason first', () => {
    // An archived division is also predecessor-linked; archived wins.
    const result = mapOne({
      isArchived: true,
      convertedFromDepartment: { id: 42, hasAnOpPlan: true },
    });

    expect(result.deleteBlockReason).toBe(
      DIVISION_DELETE_BLOCK_REASON.ALREADY_ARCHIVED,
    );
  });

  it('reports assigned users before structural blockers', () => {
    const result = mapOne({
      roleAssignments: [{ userRole: null }],
      departments: [{ id: 9 }],
    });

    expect(result.deleteBlockReason).toBe(
      DIVISION_DELETE_BLOCK_REASON.HAS_ASSIGNED_USERS,
    );
  });

  // Defect found by the live QA run: `departments` is filtered to live rows by
  // DIVISION_RELATIONS, but department.divisionId is ON DELETE CASCADE, so
  // deleteById blocks on archived children too. The flag must agree.
  it('reports associations when the only child department is archived', () => {
    const result = mapOne({ departments: [], allDepartments: [{ id: 9 }] });

    expect(result.canDelete).toBe(false);
    expect(result.deleteBlockReason).toBe(
      DIVISION_DELETE_BLOCK_REASON.HAS_ASSOCIATIONS,
    );
  });

  it('reports associations for a division with units', () => {
    const result = mapOne({ units: [{ id: 3 }] });

    expect(result.deleteBlockReason).toBe(
      DIVISION_DELETE_BLOCK_REASON.HAS_ASSOCIATIONS,
    );
  });

  it('reports own OP plans before the predecessor reason', () => {
    const result = mapOne({
      hasAnOpPlan: true,
      convertedFromDepartment: { id: 42, hasAnOpPlan: true },
    });

    expect(result.deleteBlockReason).toBe(
      DIVISION_DELETE_BLOCK_REASON.HAS_OWN_OP_PLANS,
    );
  });
});
