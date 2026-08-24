/**
 * AOP-7082 AC 12.e / 12.f — the divisions-list archive filter. Replaces the
 * binary `includeArchived` flag; the default is `ALL`, so archived divisions are
 * now visible unless the caller narrows the filter.
 *
 * Deliberately a module-local twin of `EDepartmentArchiveFilter` rather than a
 * shared enum: keeping one per module means neither the division nor the
 * department module has to import the other's enums.
 */
export enum EDivisionArchiveFilter {
  ALL = 'ALL',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}
