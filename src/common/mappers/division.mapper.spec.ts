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

/**
 * AOP-7082 AC 12.d / 12.g — the raw provenance columns must not reach the wire;
 * they are replaced by the shaped `archivedBy` / `archivedRoles`. Exposing both
 * forms is what `departmentMapper` deliberately avoids.
 */
describe('divisionMapper — archive provenance is not leaked (AOP-7082)', () => {
  const rowWithProvenance = (roleAssignments: unknown[] = []) =>
    ({
      get: () => ({
        id: 1,
        shortName: 'DIV',
        isArchived: true,
        hasAnOpPlan: false,
        departments: [],
        allDepartments: [],
        units: [],
        archivedById: 9,
        archivedRoleSnapshot: [
          { userId: 21, role: 'managing_director', fullName: 'Mary Director' },
        ],
        roleAssignments,
      }),
    }) as unknown as Division;

  it('drops the raw provenance columns on a row with no assignments', () => {
    const result = divisionMapper([rowWithProvenance()])[0];

    expect(result).not.toHaveProperty('archivedById');
    expect(result).not.toHaveProperty('archivedRoleSnapshot');
  });

  it('drops the raw provenance columns on a row with assignments', () => {
    // The mapper has two return branches, both spreading the same rest object —
    // this pins the second one so a future edit cannot reintroduce the leak on
    // only one path.
    const result = divisionMapper([rowWithProvenance([{ userRole: null }])])[0];

    expect(result).not.toHaveProperty('archivedById');
    expect(result).not.toHaveProperty('archivedRoleSnapshot');
  });
});

describe('divisionMapper — archive provenance shaping (AOP-7082)', () => {
  const plain = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    shortName: 'DIV',
    isArchived: false,
    hasAnOpPlan: false,
    departments: [],
    allDepartments: [],
    units: [],
    roleAssignments: [],
    ...overrides,
  });

  const mapOne = (overrides: Record<string, unknown> = {}) =>
    divisionMapper([{ get: () => plain(overrides) } as unknown as Division])[0];

  it('shapes archivedBy and archivedRoles on an archived division', () => {
    const result = mapOne({
      isArchived: true,
      archivedBy: { id: 9, firstName: 'Ada', lastName: 'Admin' },
      archivedRoleSnapshot: [
        { userId: 21, role: 'managing_director', fullName: 'Mary Director' },
      ],
    });

    expect(result.archivedBy).toEqual({ id: 9, fullName: 'Ada Admin' });
    expect(result.archivedRoles).toEqual([
      { userId: 21, role: 'managing_director', fullName: 'Mary Director' },
    ]);
  });

  it('reports null provenance for a live division', () => {
    const result = mapOne();

    // null / [] rather than absent, so the FE need not branch on isArchived.
    expect(result.archivedBy).toBeNull();
    expect(result.archivedRoles).toEqual([]);
  });

  it('reports an empty role list for a row archived before the migration', () => {
    // Pre-migration rows carry NULL in both columns and must not blow up.
    const result = mapOne({
      isArchived: true,
      archivedBy: null,
      archivedRoleSnapshot: null,
    });

    expect(result.archivedBy).toBeNull();
    expect(result.archivedRoles).toEqual([]);
  });

  it('shapes provenance on the with-assignments branch too', () => {
    const result = mapOne({
      isArchived: true,
      archivedBy: { id: 9, firstName: 'Ada', lastName: 'Admin' },
      archivedRoleSnapshot: [],
      roleAssignments: [{ userRole: null }],
    });

    expect(result.archivedBy).toEqual({ id: 9, fullName: 'Ada Admin' });
    expect(result.archivedRoles).toEqual([]);
  });
});
