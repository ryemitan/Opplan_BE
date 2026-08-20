/**
 * AOP-6910 AC 12.e / 12.f — the departments-list archive filter. Replaces the
 * binary `includeArchived` flag; the default is `ALL`, so archived departments
 * are now visible unless the caller narrows the filter.
 */
export enum EDepartmentArchiveFilter {
  ALL = 'ALL',
  ACTIVE = 'ACTIVE',
  ARCHIVED = 'ARCHIVED',
}
