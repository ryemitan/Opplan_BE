import { compareObjects } from '@common/helpers/object.helper';

describe('compareObjects', () => {
  it('ignores top-level uid differences', () => {
    const main = { uid: 'uuid-main', name: 'Section' };
    const copy = { uid: 'uuid-copy', name: 'Section' };

    expect(compareObjects(main, copy)).toEqual([]);
  });

  it('ignores nested uid drift inside sections', () => {
    const main = {
      sections: {
        section1: {
          uid: 'main-section-uid',
          table: {
            uid: 'main-table-uid',
            data: [
              { uid: 'main-row-1', value: 'Interest Income' },
              { uid: 'main-row-2', value: 'Fees Income' },
            ],
          },
        },
      },
    };
    const copy = {
      sections: {
        section1: {
          uid: 'copy-section-uid',
          table: {
            uid: 'copy-table-uid',
            data: [
              { uid: 'copy-row-1', value: 'Interest Income' },
              { uid: 'copy-row-2', value: 'Fees Income' },
            ],
          },
        },
      },
    };

    expect(compareObjects(main, copy)).toEqual([]);
  });

  it('still detects a real content change even when uids differ', () => {
    const main = {
      sections: {
        section1: {
          uid: 'main-uid',
          table: {
            data: [{ uid: 'main-row', value: '5000.00' }],
          },
        },
      },
    };
    const copy = {
      sections: {
        section1: {
          uid: 'copy-uid',
          table: {
            data: [{ uid: 'copy-row', value: '6000.00' }],
          },
        },
      },
    };

    const diffs = compareObjects(main, copy);

    expect(diffs).toEqual([
      {
        path: 'sections.section1.table.data.0.value',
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

    const diffs = compareObjects(main, copy);

    expect(diffs).toEqual([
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

    const diffs = compareObjects(main, copy);

    expect(diffs).toEqual([
      {
        path: 'sections.section1.content.1',
        valueInMain: { uid: 'b', text: 'Second' },
        valueInCopy: undefined,
      },
    ]);
  });
});
