export enum AuditLogListExportColumns {
  ACTOR_NAME = 'Actor name',
  ACTOR_EMAIL = 'Actor email',
  ACTION_TYPE = 'Action type',
  DATE_AND_TIME = 'Date & Time',
  AFFECTED_AREA = 'Affected area',
  SUMMARY = 'Summary',
}

export enum AuditLogDetailExportFields {
  ACTION_PERFORMED_BY = 'Action performed by',
  ACTOR_EMAIL = 'Actor email',
  ACTOR_ROLE = 'Actor role',
  ACTION_TYPE = 'Action type',
  DATE_AND_TIME = 'Date & Time',
  AFFECTED_AREA = 'Affected area',
  SUMMARY = 'Summary',
}

export enum AuditLogDetailChangesExportFields {
  FIELD = 'Field',
  OLD_VALUE = 'Old value',
  NEW_VALUE = 'New value',
}

export enum AuditLogDetailPdfSectionTitle {
  CHANGES = 'Changes',
}

/** Snapshot table row order: these keys first, then remaining keys A–Z. */
export const AUDIT_LOG_SNAPSHOT_FIELD_PRIORITY = [
  'shortName',
  'fullName',
] as const;

export enum AuditLogSnapshotTableColumns {
  FIELD = 'Field',
  VALUE = 'Value',
}
