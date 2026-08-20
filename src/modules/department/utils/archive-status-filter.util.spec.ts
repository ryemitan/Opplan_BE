import { buildArchiveStatusFilter } from './archive-status-filter.util';
import { EDepartmentArchiveFilter } from '../enums/department-archive-filter.enum';

describe('buildArchiveStatusFilter', () => {
  it('returns no predicate for ALL', () => {
    expect(buildArchiveStatusFilter(EDepartmentArchiveFilter.ALL)).toBeNull();
  });

  it('returns no predicate when the filter is absent (AC 12.f default)', () => {
    // The pre-6910 behaviour was the opposite: a missing flag HID archived rows.
    expect(buildArchiveStatusFilter(undefined)).toBeNull();
  });

  it('narrows to live rows for ACTIVE', () => {
    expect(buildArchiveStatusFilter(EDepartmentArchiveFilter.ACTIVE)).toEqual({
      isArchived: false,
    });
  });

  it('narrows to archived rows for ARCHIVED', () => {
    expect(buildArchiveStatusFilter(EDepartmentArchiveFilter.ARCHIVED)).toEqual(
      {
        isArchived: true,
      },
    );
  });

  it('treats an unrecognised value as ALL rather than silently hiding rows', () => {
    expect(
      buildArchiveStatusFilter('SOMETHING_ELSE' as EDepartmentArchiveFilter),
    ).toBeNull();
  });
});
