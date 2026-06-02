import { collectChangedSectionLabelsFromDiffs } from './op-plan-audit-sections.helper';

describe('collectChangedSectionLabelsFromDiffs', () => {
  const beforeSections = {
    section1: { title: 'Overview' },
    section4: { title: 'Objectives & Activities' },
    section6: { title: 'Staffing' },
  };
  const afterSections = {
    section1: { title: 'Overview' },
    section4: { title: 'Objectives & Activities' },
    section6: { title: 'Staffing' },
  };

  it('extracts unique section titles from structural diff paths', () => {
    const diffs = [
      { path: 'sections.section4.entities.0.name' },
      { path: 'sections.section4.entities.1.manpower' },
      { path: 'sections.section6.content.0.text' },
    ];

    const label = collectChangedSectionLabelsFromDiffs(
      diffs,
      beforeSections,
      afterSections,
    );

    expect(label).toBe('Objectives & Activities, Staffing');
  });

  it('falls back to the humanized key when a section has no title', () => {
    const diffs = [{ path: 'sections.section5.foo' }];

    const label = collectChangedSectionLabelsFromDiffs(diffs, {}, {});

    expect(label).toBe('Section5');
  });

  it('ignores non-section diff paths', () => {
    const diffs = [{ path: 'title' }, { path: 'status' }];

    const label = collectChangedSectionLabelsFromDiffs(
      diffs,
      beforeSections,
      afterSections,
    );

    expect(label).toBeUndefined();
  });

  it('returns undefined when there are no diffs', () => {
    expect(
      collectChangedSectionLabelsFromDiffs([], beforeSections, afterSections),
    ).toBeUndefined();
    expect(
      collectChangedSectionLabelsFromDiffs(
        undefined,
        beforeSections,
        afterSections,
      ),
    ).toBeUndefined();
  });
});
