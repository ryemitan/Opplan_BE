import { buildArchiveStatusFilter } from './archive-status-filter.util';
import { EDivisionArchiveFilter } from '../enums/division-archive-filter.enum';

describe('buildArchiveStatusFilter (division)', () => {
  it('maps each division archive status to its filter', () => {
    expect(buildArchiveStatusFilter(EDivisionArchiveFilter.ALL)).toBeNull();
    expect(buildArchiveStatusFilter(EDivisionArchiveFilter.ACTIVE)).toEqual({
      isArchived: false,
    });
    expect(buildArchiveStatusFilter(EDivisionArchiveFilter.ARCHIVED)).toEqual({
      isArchived: true,
    });
  });

  it('returns no predicate when the filter is absent (AC 12.f default)', () => {
    // The pre-7082 behaviour was the opposite: a missing flag HID archived rows.
    expect(buildArchiveStatusFilter(undefined)).toBeNull();
  });

  it('treats an unrecognised value as ALL rather than silently hiding rows', () => {
    expect(
      buildArchiveStatusFilter('SOMETHING_ELSE' as EDivisionArchiveFilter),
    ).toBeNull();
  });
});
