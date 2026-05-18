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
