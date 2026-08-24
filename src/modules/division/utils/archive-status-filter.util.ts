import { WhereOptions } from 'sequelize';
import { EDivisionArchiveFilter } from '@modules/division/enums/division-archive-filter.enum';

/**
 * AOP-7082 AC 12.e / 12.f — translate the 3-way archive filter into a Sequelize
 * `where` fragment, or `null` when no `isArchived` predicate should be applied.
 *
 * An absent filter means **ALL** (the DTO default): archived divisions are
 * visible unless the caller narrows. That inverts the pre-7082 behaviour, where
 * a missing `includeArchived` hid them. Shared by the list query and the count so
 * the two can never disagree — the count previously hardcoded
 * `isArchived: false` and ignored the flag entirely.
 *
 * NOTE for callers that are selection surfaces (dropdowns, pickers): AC 12.a
 * still requires archived divisions to be absent there, and the default no
 * longer gives you that. Pass `ACTIVE` explicitly.
 */
export function buildArchiveStatusFilter(
  archiveStatus?: EDivisionArchiveFilter,
): WhereOptions | null {
  switch (archiveStatus) {
    case EDivisionArchiveFilter.ACTIVE:
      return { isArchived: false };
    case EDivisionArchiveFilter.ARCHIVED:
      return { isArchived: true };
    case EDivisionArchiveFilter.ALL:
    case undefined:
    default:
      return null;
  }
}
