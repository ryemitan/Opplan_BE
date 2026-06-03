import { buildUnitAuditChanges } from './audit-log-snapshot-diff.helper';

describe('buildUnitAuditChanges', () => {
  it('emits Association (type) and the org-name row when switching Department -> Division', () => {
    const changes = buildUnitAuditChanges({
      before: { divisionId: null, departmentId: 5 },
      after: { divisionId: 9, departmentId: null },
      extrasBefore: { departmentShortName: 'OldDept' },
      extrasAfter: { divisionShortName: 'newTest' },
    });

    expect(changes).toEqual(
      expect.arrayContaining([
        { field: 'Association', oldValue: 'Department', newValue: 'Division' },
        { field: 'Division', oldValue: 'OldDept', newValue: 'newTest' },
      ]),
    );
  });

  it('labels the org row by the resulting type when only the division changes', () => {
    const changes = buildUnitAuditChanges({
      before: { divisionId: 1, departmentId: null },
      after: { divisionId: 2, departmentId: null },
      extrasBefore: { divisionShortName: 'divA' },
      extrasAfter: { divisionShortName: 'divB' },
    });

    expect(changes).toEqual([
      { field: 'Division', oldValue: 'divA', newValue: 'divB' },
    ]);
  });

  it('emits a Head of unit row on removal', () => {
    const changes = buildUnitAuditChanges({
      before: { divisionId: 1, departmentId: null },
      after: { divisionId: 1, departmentId: null },
      extrasBefore: {
        divisionShortName: 'divA',
        headOfUnitFullName: 'John Doe',
      },
      extrasAfter: { divisionShortName: 'divA' },
    });

    expect(changes).toEqual([
      { field: 'Head of unit', oldValue: 'John Doe', newValue: null },
    ]);
  });

  it('returns no rows when nothing changed', () => {
    const changes = buildUnitAuditChanges({
      before: { divisionId: 1, departmentId: null },
      after: { divisionId: 1, departmentId: null },
      extrasBefore: { divisionShortName: 'divA', headOfUnitFullName: 'John' },
      extrasAfter: { divisionShortName: 'divA', headOfUnitFullName: 'John' },
    });

    expect(changes).toEqual([]);
  });
});
