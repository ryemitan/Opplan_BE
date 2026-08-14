/**
 * Organizational levels a managed Tier (AOP-1234) can map to. A tier carries
 * one or more of these (via the `tier_organizational_level` junction),
 * constrained by combination rules, and the set drives the tier's objective
 * hierarchy + permission behaviour.
 */
export enum EOrganizationalLevel {
  CLUSTER = 'cluster',
  DIVISION = 'division',
  STANDALONE_DEPARTMENT = 'standalone_department',
  REPORTING_DEPARTMENT = 'reporting_department',
  UNIT = 'unit',
}
