import { compareObjects } from '../../common/helpers/object.helper';

describe('compareObjects', () => {
  it('ignores top-level uid and rowId differences', () => {
    const main = { uid: 'uuid-main', name: 'Section' };
    const copy = { rowId: 'legacy-row', name: 'Section' };

    expect(compareObjects(main, copy)).toEqual([]);
  });

  it('ignores main-only archive/lifecycle fields absent on the copy', () => {
    // Main (OperationPlan) carries archive fields; the copy never does.
    const main = {
      title: 'Plan',
      status: 'DRAFT',
      isArchived: false,
      archivedAt: null,
      archivedByUserId: null,
      archiveReason: null,
      exemptFromAutoArchive: false,
    };
    const copy = {
      title: 'Plan',
      status: 'DRAFT',
    };

    expect(compareObjects(main, copy)).toEqual([]);
  });

  it('ignores the copy-only baseSections field absent on the main plan', () => {
    // The edit copy carries a fork-time `baseSections` snapshot (AOP-3677);
    // the main plan never does. Without excluding it, every copy would diff
    // against main on `baseSections` — breaking the publish gate and the
    // "discard unchanged copy" paths that rely on an empty diff.
    const main = { title: 'Plan', sections: { section1: { title: 'A' } } };
    const copy = {
      title: 'Plan',
      sections: { section1: { title: 'A' } },
      baseSections: { section1: { title: 'A' } },
    };

    expect(compareObjects(main, copy)).toEqual([]);
  });

  it('ignores uid/rowId drift inside section table rows', () => {
    // Mirrors assignSectionUids: transformed side has `uid` and no `rowId`,
    // stale side still carries the legacy `rowId`.
    const main = {
      sections: {
        section6: {
          table: {
            uid: 'main-table-uid',
            data: [
              { uid: 'row-1', value: 'Interest Income' },
              { uid: 'row-2', value: 'Fees Income' },
            ],
          },
        },
      },
    };
    const copy = {
      sections: {
        section6: {
          table: {
            data: [
              { rowId: 'row-1', value: 'Interest Income' },
              { rowId: 'row-2', value: 'Fees Income' },
            ],
          },
        },
      },
    };

    expect(compareObjects(main, copy)).toEqual([]);
  });

  it('still detects a real content change even when uids/rowIds differ', () => {
    const main = {
      sections: {
        section6: {
          table: {
            data: [{ uid: 'main-row', value: '5000.00' }],
          },
        },
      },
    };
    const copy = {
      sections: {
        section6: {
          table: {
            data: [{ rowId: 'copy-row', value: '6000.00' }],
          },
        },
      },
    };

    expect(compareObjects(main, copy)).toEqual([
      {
        path: 'sections.section6.table.data.0.value',
        valueInMain: '5000.00',
        valueInCopy: '6000.00',
      },
    ]);
  });

  it('still detects an added array item', () => {
    const main = {
      sections: {
        section1: {
          content: [{ uid: 'a', text: 'First' }],
        },
      },
    };
    const copy = {
      sections: {
        section1: {
          content: [
            { uid: 'a', text: 'First' },
            { uid: 'b', text: 'Second' },
          ],
        },
      },
    };

    expect(compareObjects(main, copy)).toEqual([
      {
        path: 'sections.section1.content.1',
        valueInMain: undefined,
        valueInCopy: { uid: 'b', text: 'Second' },
      },
    ]);
  });

  it('still detects a removed array item', () => {
    const main = {
      sections: {
        section1: {
          content: [
            { uid: 'a', text: 'First' },
            { uid: 'b', text: 'Second' },
          ],
        },
      },
    };
    const copy = {
      sections: {
        section1: {
          content: [{ uid: 'a', text: 'First' }],
        },
      },
    };

    expect(compareObjects(main, copy)).toEqual([
      {
        path: 'sections.section1.content.1',
        valueInMain: { uid: 'b', text: 'Second' },
        valueInCopy: undefined,
      },
    ]);
  });
});
