import {
  expandArchivedConversionLinks,
  IConversionLinkEdges,
} from './expand-archived-conversion-links.util';

/**
 * Conversion-link permission expansion (AOP-4875 §2.6). Access to a live
 * successor grants access to its archived predecessor's plans and vice versa,
 * iterated to a fixpoint so a dept→div→dept round-trip resolves in one pass.
 */
describe('expandArchivedConversionLinks', () => {
  const noEdges: IConversionLinkEdges = {
    departmentToDivision: [],
    divisionToDepartment: [],
  };

  it('adds the archived predecessor department when its successor division is in scope', () => {
    // dept 10 was converted into division 20; user is assigned to division 20.
    const edges: IConversionLinkEdges = {
      departmentToDivision: [{ departmentId: 10, divisionId: 20 }],
      divisionToDepartment: [],
    };

    const result = expandArchivedConversionLinks(
      { departmentIds: [], divisionIds: [20], subsidiaryIds: [] },
      edges,
    );

    expect(result.departmentIds.sort()).toEqual([10]);
    expect(result.divisionIds.sort()).toEqual([20]);
  });

  it('adds the archived predecessor division when its successor department is in scope', () => {
    // division 30 was converted into department 40; user is assigned to dept 40.
    const edges: IConversionLinkEdges = {
      departmentToDivision: [],
      divisionToDepartment: [{ divisionId: 30, departmentId: 40 }],
    };

    const result = expandArchivedConversionLinks(
      { departmentIds: [40], divisionIds: [], subsidiaryIds: [] },
      edges,
    );

    expect(result.divisionIds.sort()).toEqual([30]);
    expect(result.departmentIds.sort()).toEqual([40]);
  });

  it('expands across a dept→div→dept round-trip to a fixpoint', () => {
    // History: dept 1 → division 2 → dept 3 (live). Both intermediate rows
    // are archived. A user on dept 3 must reach dept 1 through division 2.
    const edges: IConversionLinkEdges = {
      departmentToDivision: [{ departmentId: 1, divisionId: 2 }],
      divisionToDepartment: [{ divisionId: 2, departmentId: 3 }],
    };

    const result = expandArchivedConversionLinks(
      { departmentIds: [3], divisionIds: [], subsidiaryIds: [] },
      edges,
    );

    expect(result.departmentIds.sort((a, b) => a - b)).toEqual([1, 3]);
    expect(result.divisionIds.sort((a, b) => a - b)).toEqual([2]);
  });

  it('is idempotent — re-running on an expanded set adds nothing (no double-apply)', () => {
    const edges: IConversionLinkEdges = {
      departmentToDivision: [{ departmentId: 10, divisionId: 20 }],
      divisionToDepartment: [],
    };

    const once = expandArchivedConversionLinks(
      { departmentIds: [], divisionIds: [20], subsidiaryIds: [] },
      edges,
    );
    const twice = expandArchivedConversionLinks(once, edges);

    expect(twice.departmentIds.sort()).toEqual(once.departmentIds.sort());
    expect(twice.divisionIds.sort()).toEqual(once.divisionIds.sort());
  });

  it('passes ids through unchanged when there are no conversion links', () => {
    const result = expandArchivedConversionLinks(
      { departmentIds: [5], divisionIds: [6], subsidiaryIds: [7] },
      noEdges,
    );

    expect(result).toEqual({
      departmentIds: [5],
      divisionIds: [6],
      subsidiaryIds: [7],
    });
  });

  it('never touches subsidiaryIds', () => {
    const edges: IConversionLinkEdges = {
      departmentToDivision: [{ departmentId: 10, divisionId: 20 }],
      divisionToDepartment: [],
    };

    const result = expandArchivedConversionLinks(
      { departmentIds: [], divisionIds: [20], subsidiaryIds: [99] },
      edges,
    );

    expect(result.subsidiaryIds).toEqual([99]);
  });
});
