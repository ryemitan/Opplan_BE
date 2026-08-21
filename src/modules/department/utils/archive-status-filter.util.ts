import { WhereOptions } from 'sequelize';
import { EDepartmentArchiveFilter } from '@modules/department/enums/department-archive-filter.enum';

/**
 * AOP-6910 AC 12.e / 12.f — translate the 3-way archive filter into a Sequelize
 * `where` fragment, or `null` when no `isArchived` predicate should be applied.
 *
 * An absent filter means **ALL** (the DTO default): archived departments are
 * visible unless the caller narrows. That inverts the pre-6910 behaviour, where
 * a missing `includeArchived` hid them. Shared by the list query and the count
 * so the two can never disagree — the count previously hardcoded
 * `isArchived: false` and drifted from the rows.
 */
export function buildArchiveStatusFilter(
  archiveStatus?: EDepartmentArchiveFilter,
): WhereOptions | null {
  switch (archiveStatus) {
    case EDepartmentArchiveFilter.ACTIVE:
      return { isArchived: false };
    case EDepartmentArchiveFilter.ARCHIVED:
      return { isArchived: true };
    case EDepartmentArchiveFilter.ALL:
    case undefined:
    default:
      return null;
  }
}
