import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';
import { EDepartmentType } from '@common/enums/department';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { humanizeEnum } from '@modules/audit-log/helpers/audit-log-search.helper';
import {
  IAuditLogActor,
  IAuditLogChange,
  ISeqAuditLogProperties,
} from '@modules/audit-log/interfaces/seq.interface';

export type TAuditLogDetailFieldSpec = {
  /** Output key in `details.snapshot` (camelCase; FE humanizes labels). */
  key: string;
  /** Source keys tried in order on snapshot + extras. */
  sources?: string[];
  transform?: (value: unknown, ctx: TProjectionContext) => unknown | undefined;
};

export type TAuditLogDetailSchema = {
  /** When true, omit `snapshot` entirely (e.g. login/logout). */
  omitSnapshot?: boolean;
  snapshotFields?: TAuditLogDetailFieldSpec[];
  /** Top-level detail keys (outside snapshot), sourced from props/extras. */
  extraDetailFields?: string[];
  /** Map internal change `field` to PDF-friendly label. */
  changeFieldLabels?: Record<string, string>;
  /** Drop these change fields from the API response. */
  dropChangeFields?: Set<string>;
  /**
   * When true, `changes[].field` is passed through verbatim (only the
   * `changeFieldLabels` override applies) instead of being humanized — for
   * entities whose change fields are already human-readable, pre-composed
   * strings (e.g. OP Plan Template's "<Area> — <Type>").
   */
  passthroughChangeFields?: boolean;
};

export type TProjectionContext = {
  snapshot: Record<string, unknown>;
  props: ISeqAuditLogProperties;
  extras: Record<string, unknown>;
  entityName?: string;
  actionType: EAuditAction;
  entityType: EAuditEntity;
};

/**
 * Tier labels for audit rows that carry only a tier **id**.
 *
 * A fallback for history, not the primary path: emitters send `tierName`
 * alongside `tierId` since AOP-7083, and `tierDisplay` prefers it. This map
 * cannot answer for an admin-created tier — the projection is a pure sync
 * function with no DB access, which is exactly why the name is resolved at emit
 * time instead. Audit rows are never rewritten, so rows written before that
 * change still need these three.
 */
const TIER_ID_TO_NAME: Record<number, string> = {
  [EAssessmentLevelIdObjective.TIER_1]: 'Tier 1',
  [EAssessmentLevelIdObjective.TIER_2]: 'Tier 2',
  [EAssessmentLevelIdObjective.TIER_2_5]: 'Tier 2.5',
};

const INTERNAL_CHANGE_FIELDS = new Set([
  'assignmentId',
  'assignment',
  'tierId',
  'parentIds',
  'typeId',
  'parentId',
  'clusterId',
  'divisionId',
  'departmentId',
  'subsidiaryId',
  'unitId',
  'headOfUnitId',
  'isConflictsResolved',
  'isOperationPlanCopy',
  'mainOpPlanId',
  'entityType',
  'entityId',
  'opPlanId',
  'responsibleKind',
  'parentWorkEntityType',
  'glSubheadId',
  'uploadBatchId',
  'mimeType',
  'fileType',
  'settingKey',
]);

const RESERVED_PROP_KEYS = new Set([
  'auditLogType',
  'actionType',
  'entityType',
  'entityId',
  'entityName',
  'actorId',
  'actorFullName',
  'actorEmail',
  'actorRoles',
  'metadata',
  'snapshot',
  'changes',
  'previousStatus',
  'newStatus',
  'feedback',
  'timestamp',
  'summarySearchTerms',
  'summarySearchText',
  'actorRoleDisplay',
]);

const FALLBACK_SNAPSHOT_KEYS = new Set([
  'shortName',
  'fullName',
  'name',
  'title',
  'opPlanTitle',
  'measureName',
  'measureId',
]);

function field(
  key: string,
  sources?: string[],
  transform?: TAuditLogDetailFieldSpec['transform'],
): TAuditLogDetailFieldSpec {
  return { key, sources: sources ?? [key], transform };
}

function pickFirst(
  sources: string[],
  ctx: TProjectionContext,
): unknown | undefined {
  for (const source of sources) {
    const fromSnapshot = ctx.snapshot[source];
    if (
      fromSnapshot !== undefined &&
      fromSnapshot !== null &&
      fromSnapshot !== ''
    ) {
      return fromSnapshot;
    }
    const fromExtras = ctx.extras[source];
    if (fromExtras !== undefined && fromExtras !== null && fromExtras !== '') {
      return fromExtras;
    }
  }
  return undefined;
}

function humanizeRolesValue(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (Array.isArray(value)) {
    const parts = value
      .filter((r) => r !== undefined && r !== null && String(r).trim() !== '')
      .map((r) => humanizeEnum(String(r)));
    return parts.length ? parts.join(', ') : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => (p.includes('_') ? humanizeEnum(p) : p))
        .join(', ');
    }
    return trimmed.includes('_') ? humanizeEnum(trimmed) : trimmed;
  }
  return String(value);
}

/**
 * A tier's display label. A non-empty string is taken as-is (the `tierName` an
 * emitter sends); a bare id falls back to `TIER_ID_TO_NAME` for historic rows.
 */
function tierDisplay(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  const num = Number(value);
  if (!Number.isNaN(num) && TIER_ID_TO_NAME[num]) {
    return TIER_ID_TO_NAME[num];
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return undefined;
}

/** Snapshot `name`, falling back to the event's `entityName` when unset. */
function nameOrEntityName(
  value: unknown,
  ctx: TProjectionContext,
): unknown | undefined {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return ctx.entityName;
}

function responsibleDisplay(
  _value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  const division =
    ctx.snapshot.divisionShortName ?? ctx.extras.divisionShortName;
  const department =
    ctx.snapshot.departmentShortName ?? ctx.extras.departmentShortName;
  if (typeof division === 'string' && division.trim()) {
    return division;
  }
  if (typeof department === 'string' && department.trim()) {
    return department;
  }
  return undefined;
}

function associationDisplay(
  _value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  return responsibleDisplay(undefined, ctx);
}

function linkedParentDisplay(
  _value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  const linked = ctx.snapshot.linkedParentLabel ?? ctx.extras.linkedParentLabel;
  if (typeof linked === 'string' && linked.trim()) {
    return linked;
  }
  const parentType = ctx.snapshot.parentWorkEntityType;
  const parentName = ctx.snapshot.parentWorkEntityName;
  if (parentType && parentName) {
    return `${parentType}: ${parentName}`;
  }
  return undefined;
}

function targetTypeDisplay(
  value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  const name = ctx.snapshot.targetTypeName ?? ctx.extras.targetTypeName;
  if (typeof name === 'string' && name.trim()) {
    return name;
  }
  if (value !== undefined && value !== null) {
    return String(value);
  }
  return undefined;
}

function timeSpentDisplay(
  _value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  const spent = ctx.extras.timeSpent ?? ctx.snapshot.timeSpent;
  const unit = ctx.extras.timeSpentUnit ?? ctx.snapshot.timeSpentUnit;
  if (spent === undefined || spent === null) {
    return undefined;
  }
  const unitStr =
    typeof unit === 'string' && unit.trim()
      ? humanizeEnum(unit)
      : unit != null
        ? String(unit)
        : '';
  return unitStr ? `${spent} ${unitStr}` : String(spent);
}

function progressActivityNameDisplay(
  _value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  const fromSnapshot = ctx.snapshot.activityName;
  if (typeof fromSnapshot === 'string' && fromSnapshot.trim()) {
    return fromSnapshot;
  }
  return undefined;
}

function departmentOrDivisionDisplay(
  _value: unknown,
  ctx: TProjectionContext,
): string | undefined {
  const division = ctx.snapshot.divisionShortName;
  const department = ctx.snapshot.departmentShortName;
  if (typeof department === 'string' && department.trim()) {
    return department;
  }
  if (typeof division === 'string' && division.trim()) {
    return division;
  }
  return undefined;
}

const USER_PERSON_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('employeeId'),
  field('fullName'),
  field('email'),
  field('designation', ['designation', 'jobTitleShortName']),
  field('role', ['roleDisplay', 'roles'], humanizeRolesValue),
];

const SHORT_FULL_PAIR: TAuditLogDetailFieldSpec[] = [
  field('shortName'),
  field('fullName'),
];

const CLUSTER_REPORTING_TO: TAuditLogDetailFieldSpec[] = [
  field('reportingTo', ['reportingToFullName', 'reportingToShortName']),
];

const SHORT_FULL_UPDATE: TAuditLogDetailFieldSpec[] = [
  field('shortName'),
  field('fullName'),
  ...CLUSTER_REPORTING_TO,
];

const CLUSTER_PERSONNEL: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  ...CLUSTER_REPORTING_TO,
  field('executive', ['executiveFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('specialAssistant', ['specialAssistantFullNames']),
  field('delegatedAuthority', ['delegatedAuthorityFullNames']),
  field('officeManager', ['officeManagerFullNames']),
];

const DIVISION_PERSONNEL: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field('cluster', ['clusterShortName']),
  field('managingDirector', ['managingDirectorFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('officeManager', ['officeManagerFullNames']),
];

const DEPARTMENT_PERSONNEL: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field('cluster', ['clusterShortName']),
  field('division', ['divisionShortName']),
  field('headOfDepartment', ['headOfDepartmentFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('officeManager', ['officeManagerFullNames']),
];

const SUBSIDIARY_PERSONNEL: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field('cluster', ['clusterShortName']),
  field('ceo', ['subsidiaryCeoFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('officeManager', ['officeManagerFullNames']),
];

const UNIT_CREATE: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field(
    'association',
    ['divisionShortName', 'departmentShortName'],
    associationDisplay,
  ),
  field('headOfUnit', ['headOfUnitFullName']),
];

const UNIT_DELETE: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field(
    'association',
    ['divisionShortName', 'departmentShortName'],
    associationDisplay,
  ),
];

// AOP-6760 — org-entity hierarchy change (conversion) logs.
// Optional leading "Converted from …" line on the Create logs, rendered only when the
// entity was produced by a conversion (source key absent on manual creates → dropped by
// projectSnapshot). Source keys are entity-specific so the humanized label reads
// "Converted from Department" / "Converted from Division". Set by the emitters (Phase 3).
const DIVISION_CREATE: TAuditLogDetailFieldSpec[] = [
  field('convertedFromDepartment', ['convertedFromDepartmentShortName']),
  ...DIVISION_PERSONNEL,
];

const DEPARTMENT_CREATE: TAuditLogDetailFieldSpec[] = [
  field('convertedFromDivision', ['convertedFromDivisionShortName']),
  ...DEPARTMENT_PERSONNEL,
];

const UNIT_CREATE_WITH_CONVERSION: TAuditLogDetailFieldSpec[] = [
  field('convertedFromDepartment', ['convertedFromDepartmentShortName']),
  ...UNIT_CREATE,
];

// Department → Division (upgrade). `division` is the department's former parent division
// (optional — standalone departments have none); `upgradedToDivision` is the successor.
const UPGRADE_TO_DIVISION_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field('cluster', ['clusterShortName']),
  field('division', ['divisionShortName']),
  field('headOfDepartment', ['headOfDepartmentFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('officeManager', ['officeManagerFullNames']),
  field('departmentAdministrator', ['departmentAdministratorFullNames']),
  field('upgradedToDivision', ['upgradedToDivisionShortName']),
];

// Division → Department (downgrade). `departmentDivision` is optional (only when the new
// department reports to a division).
const DOWNGRADE_TO_DEPARTMENT_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field('cluster', ['clusterShortName']),
  field('managingDirector', ['managingDirectorFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('officeManager', ['officeManagerFullNames']),
  field('divisionAdministrator', ['divisionAdministratorFullNames']),
  field('downgradedToDepartment', ['downgradedToDepartmentShortName']),
  field('departmentCluster', ['departmentClusterShortName']),
  field('departmentDivision', ['departmentDivisionShortName']),
];

// Department → Unit (downgrade). UNWIRED — no emitter yet (the Dept→Unit conversion
// feature does not exist); schema is registered so the log renders when that feature lands.
const DOWNGRADE_TO_UNIT_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  ...SHORT_FULL_PAIR,
  field('cluster', ['clusterShortName']),
  field('division', ['divisionShortName']),
  field('headOfDepartment', ['headOfDepartmentFullName']),
  field('personalAssistant', ['personalAssistantFullNames']),
  field('officeManager', ['officeManagerFullNames']),
  field('departmentAdministrator', ['departmentAdministratorFullNames']),
  field('downgradedToUnit', ['downgradedToUnitShortName']),
  field('unitAssociation', ['unitAssociationShortName']),
];

const OBJECTIVE_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('name'),
  field('tier', ['tier', 'tierName', 'tierId'], tierDisplay),
  field(
    'responsible',
    ['responsible', 'divisionShortName', 'departmentShortName'],
    responsibleDisplay,
  ),
];

// AOP-6912 — CRUD Tiers. Create/Delete/Retire/Reactivate all show the same
// "Name + Organizational Layer" pair; Update shows only the current name and
// lets `changes[]` carry what moved.
const TIER_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('name', ['name'], nameOrEntityName),
  // AOP-6914 renamed the field to a single `organizationalLayer`. The older
  // source keys stay in the lookup so audit rows written before that rename
  // still render — audit logs are historic and are never rewritten.
  // `humanizeRolesValue` handles both shapes: the old array of org levels and
  // the new scalar layer.
  field(
    'organizationalLayer',
    ['organizationalLayer', 'organizationalLevels', 'organizationalLevel'],
    humanizeRolesValue,
  ),
];

const TIER_UPDATE_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('name', ['name'], nameOrEntityName),
];

const WORK_ENTITY_CREATE: TAuditLogDetailFieldSpec[] = [
  field('name'),
  field(
    'linkedTo',
    ['linkedParentLabel', 'parentWorkEntityName'],
    linkedParentDisplay,
  ),
];

const WORK_ENTITY_KEY_ACTIVITY: TAuditLogDetailFieldSpec[] = [
  field('name'),
  field('responsible', ['responsibleEntityShortName'], (v) =>
    typeof v === 'string' ? v : undefined,
  ),
];

const MEASURE_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('id', ['measureId']),
  field('name', ['measureName', 'name']),
  field('targetType', ['targetTypeName', 'targetType'], targetTypeDisplay),
  field('description'),
];

const OP_PLAN_TITLE_ONLY: TAuditLogDetailFieldSpec[] = [
  field('title', ['opPlanTitle', 'title']),
];

const OP_PLAN_WORKFLOW_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('opPlanTitle', ['opPlanTitle', 'title']),
];

const OP_PLAN_ARCHIVE_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('opPlanTitle', ['opPlanTitle', 'title']),
  field('status'),
];

const CRR_VERSION_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('domain', ['domainName']),
  field('subCategory', ['subCategoryName']),
  field('glSubhead', ['glSubheadName']),
  field('batchId', ['uploadBatchId']),
  field('version', ['versionNumber', 'versionName']),
];

const CRR_FAILED_VERSION_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('domain', ['domainName']),
  field('subCategory', ['subCategoryName']),
  field('glSubhead', ['glSubheadName']),
  field('failureStatus', ['failureStatus']),
];

const FILE_DETAILS: TAuditLogDetailFieldSpec[] = [
  field('opPlan', ['opPlanTitle']),
  field('file', ['fileName']),
];

const PROGRESS_COMPLETE: TAuditLogDetailFieldSpec[] = [
  field('name', ['activityName'], progressActivityNameDisplay),
  field('parentActivity', ['parentActivityName']),
  field(
    'departmentOrDivision',
    ['divisionShortName', 'departmentShortName'],
    departmentOrDivisionDisplay,
  ),
  field('manpower', ['manpower']),
  field('timeSpent', ['timeSpent'], timeSpentDisplay),
];

const USER_CHANGE_LABELS: Record<string, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  email: 'Email',
  employeeId: 'Employee ID',
  jobTitleId: 'Designation',
  Assignment: 'Assignment',
  Roles: 'Roles',
  shortName: 'Short name',
  fullName: 'Full name',
  name: 'Name',
  title: 'Title',
  description: 'Description',
  targetTypeId: 'Target type',
  targetType: 'Target type',
  tier: 'Tier',
  linkedTo: 'Linked to',
  status: 'Status',
  year: 'Year',
  previousValue: 'Previous value',
  newValue: 'New value',
};

const DIVISION_CHANGE_LABELS: Record<string, string> = {
  ...USER_CHANGE_LABELS,
  canHasAnOpPlan: 'Does this division have an OP Plan?',
  workProgramContribution:
    'Does this division contribute to the Work Programme Initiatives and Activities?',
};

const DEPARTMENT_CHANGE_LABELS: Record<string, string> = {
  ...USER_CHANGE_LABELS,
  canHasAnOpPlan: 'Does this department have an OP Plan?',
  workProgramContribution:
    'Does this department contribute to the Work Programme Initiatives and Activities?',
};

const SUBSIDIARY_CHANGE_LABELS: Record<string, string> = {
  ...USER_CHANGE_LABELS,
  canHasAnOpPlan: 'Does this subsidiary have an OP Plan?',
  workProgramContribution:
    'Does this subsidiary contribute to the Work Programme Initiatives and Activities?',
};

const TIER_CHANGE_LABELS: Record<string, string> = {
  ...USER_CHANGE_LABELS,
  organizationalLayer: 'Organizational Layer',
  // Retained for audit rows emitted before the AOP-6914 rename.
  organizationalLevels: 'Organizational Level',
};

const WORK_ENTITY_CHANGE_LABELS: Record<string, string> = {
  ...USER_CHANGE_LABELS,
  linkedItems: 'Linked items',
};

function schemaKey(entityType: EAuditEntity, actionType: EAuditAction): string {
  return `${entityType}:${actionType}`;
}

const SCHEMA_REGISTRY = new Map<string, TAuditLogDetailSchema>();

function register(
  entityType: EAuditEntity,
  actionType: EAuditAction,
  schema: TAuditLogDetailSchema,
): void {
  SCHEMA_REGISTRY.set(schemaKey(entityType, actionType), schema);
}

function registerCrud(
  entityType: EAuditEntity,
  createFields: TAuditLogDetailFieldSpec[],
  updateFields: TAuditLogDetailFieldSpec[] = SHORT_FULL_UPDATE,
  deleteFields: TAuditLogDetailFieldSpec[] = createFields,
  changeFieldLabels: Record<string, string> = USER_CHANGE_LABELS,
): void {
  register(entityType, EAuditAction.CREATE, { snapshotFields: createFields });
  register(entityType, EAuditAction.UPDATE, {
    snapshotFields: updateFields,
    changeFieldLabels,
    dropChangeFields: INTERNAL_CHANGE_FIELDS,
  });
  register(entityType, EAuditAction.DELETE, { snapshotFields: deleteFields });
}

// User
register(EAuditEntity.USER, EAuditAction.CREATE, {
  snapshotFields: USER_PERSON_SNAPSHOT,
});
register(EAuditEntity.USER, EAuditAction.UPDATE, {
  snapshotFields: [
    field('employeeId', ['employeeId'], (v, ctx) => {
      if (v !== undefined && v !== null && v !== '') {
        return v;
      }
      const change = ctx.props.changes?.find((c) => c.field === 'employeeId');
      return change?.newValue ?? change?.oldValue;
    }),
    field('fullName', ['fullName'], (_v, ctx) => {
      if (typeof _v === 'string' && _v.trim()) {
        return _v;
      }
      return ctx.entityName;
    }),
  ],
  changeFieldLabels: USER_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
register(EAuditEntity.USER, EAuditAction.DEACTIVATE, {
  snapshotFields: USER_PERSON_SNAPSHOT,
});
register(EAuditEntity.USER, EAuditAction.REACTIVATE, {
  snapshotFields: USER_PERSON_SNAPSHOT,
});

// Authentication
register(EAuditEntity.AUTHENTICATION, EAuditAction.LOGIN, {
  omitSnapshot: true,
});
register(EAuditEntity.AUTHENTICATION, EAuditAction.LOGOUT, {
  omitSnapshot: true,
});
register(EAuditEntity.AUTHENTICATION, EAuditAction.FAILED_LOGIN, {
  omitSnapshot: true,
  extraDetailFields: ['serverError'],
});

// Org structure
register(EAuditEntity.CLUSTER, EAuditAction.CREATE, {
  snapshotFields: CLUSTER_PERSONNEL,
});
register(EAuditEntity.CLUSTER, EAuditAction.UPDATE, {
  snapshotFields: SHORT_FULL_UPDATE,
  changeFieldLabels: USER_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
register(EAuditEntity.CLUSTER, EAuditAction.DELETE, {
  snapshotFields: SHORT_FULL_PAIR,
});

registerCrud(
  EAuditEntity.DIVISION,
  DIVISION_CREATE,
  SHORT_FULL_UPDATE,
  DIVISION_PERSONNEL,
  DIVISION_CHANGE_LABELS,
);
registerCrud(
  EAuditEntity.DEPARTMENT,
  DEPARTMENT_CREATE,
  SHORT_FULL_UPDATE,
  DEPARTMENT_PERSONNEL,
  DEPARTMENT_CHANGE_LABELS,
);
registerCrud(
  EAuditEntity.SUBSIDIARY,
  SUBSIDIARY_PERSONNEL,
  SHORT_FULL_UPDATE,
  SUBSIDIARY_PERSONNEL,
  SUBSIDIARY_CHANGE_LABELS,
);
register(EAuditEntity.UNIT, EAuditAction.CREATE, {
  snapshotFields: UNIT_CREATE_WITH_CONVERSION,
});
register(EAuditEntity.UNIT, EAuditAction.UPDATE, {
  snapshotFields: SHORT_FULL_UPDATE,
  changeFieldLabels: USER_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
register(EAuditEntity.UNIT, EAuditAction.DELETE, {
  snapshotFields: UNIT_DELETE,
});

// AOP-6760 — org-entity hierarchy change (upgrade / downgrade) logs.
register(EAuditEntity.DEPARTMENT, EAuditAction.UPGRADE_TO_DIVISION, {
  snapshotFields: UPGRADE_TO_DIVISION_SNAPSHOT,
});
register(EAuditEntity.DIVISION, EAuditAction.DOWNGRADE_TO_DEPARTMENT, {
  snapshotFields: DOWNGRADE_TO_DEPARTMENT_SNAPSHOT,
});
// UNWIRED — no emitter yet (Dept→Unit conversion feature does not exist).
register(EAuditEntity.DEPARTMENT, EAuditAction.DOWNGRADE_TO_UNIT, {
  snapshotFields: DOWNGRADE_TO_UNIT_SNAPSHOT,
});

registerCrud(EAuditEntity.JOB_TITLE, SHORT_FULL_PAIR);

// AOP-6912 — Tier management (Platform-Admin only; no org metadata is emitted,
// so the scope clauses never match a non-full-access admin).
register(EAuditEntity.TIER, EAuditAction.CREATE, {
  snapshotFields: TIER_SNAPSHOT,
});
register(EAuditEntity.TIER, EAuditAction.UPDATE, {
  snapshotFields: TIER_UPDATE_SNAPSHOT,
  changeFieldLabels: TIER_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
register(EAuditEntity.TIER, EAuditAction.DELETE, {
  snapshotFields: TIER_SNAPSHOT,
});
register(EAuditEntity.TIER, EAuditAction.RETIRE, {
  snapshotFields: TIER_SNAPSHOT,
});
register(EAuditEntity.TIER, EAuditAction.REACTIVATE, {
  snapshotFields: TIER_SNAPSHOT,
});

// Objectives
register(EAuditEntity.OBJECTIVE, EAuditAction.CREATE, {
  snapshotFields: OBJECTIVE_SNAPSHOT,
});
register(EAuditEntity.OBJECTIVE, EAuditAction.UPDATE, {
  snapshotFields: [
    field('name', ['name'], (_v, ctx) => {
      if (typeof _v === 'string' && _v.trim()) {
        return _v;
      }
      return ctx.entityName;
    }),
    field('tier', ['tier', 'tierName', 'tierId'], tierDisplay),
  ],
  changeFieldLabels: USER_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
register(EAuditEntity.OBJECTIVE, EAuditAction.DELETE, {
  snapshotFields: OBJECTIVE_SNAPSHOT,
});
register(EAuditEntity.OBJECTIVE, EAuditAction.RETIRE, {
  snapshotFields: OBJECTIVE_SNAPSHOT,
});
register(EAuditEntity.OBJECTIVE, EAuditAction.REACTIVATE, {
  snapshotFields: OBJECTIVE_SNAPSHOT,
});

// Work entities
const NAME_ONLY_UPDATE: TAuditLogDetailFieldSpec[] = [
  field('name', ['name'], (_v, ctx) => {
    if (typeof _v === 'string' && _v.trim()) {
      return _v;
    }
    return ctx.entityName;
  }),
];

function registerWorkEntity(
  entityType: EAuditEntity,
  createFields: TAuditLogDetailFieldSpec[],
): void {
  register(entityType, EAuditAction.CREATE, { snapshotFields: createFields });
  register(entityType, EAuditAction.UPDATE, {
    snapshotFields: NAME_ONLY_UPDATE,
    changeFieldLabels: WORK_ENTITY_CHANGE_LABELS,
    dropChangeFields: INTERNAL_CHANGE_FIELDS,
  });
  register(entityType, EAuditAction.DELETE, {
    snapshotFields: createFields,
  });
}

const PROJECT_RESPONSIBLE_FIELD = field(
  'responsible',
  ['responsibleEntityShortName'],
  (v) => (typeof v === 'string' ? v : undefined),
);

const PROJECT_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('name'),
  PROJECT_RESPONSIBLE_FIELD,
  field(
    'linkedTo',
    ['linkedParentLabel', 'parentWorkEntityName'],
    linkedParentDisplay,
  ),
];

const PROJECT_UPDATE_SNAPSHOT: TAuditLogDetailFieldSpec[] = [
  field('name', ['name'], (_v, ctx) => {
    if (typeof _v === 'string' && _v.trim()) {
      return _v;
    }
    return ctx.entityName;
  }),
  PROJECT_RESPONSIBLE_FIELD,
  field(
    'linkedTo',
    ['linkedParentLabel', 'parentWorkEntityName'],
    linkedParentDisplay,
  ),
];

registerWorkEntity(EAuditEntity.INITIATIVE, WORK_ENTITY_CREATE);
registerWorkEntity(EAuditEntity.PROGRAMME, WORK_ENTITY_CREATE);
register(EAuditEntity.PROJECT, EAuditAction.CREATE, {
  snapshotFields: PROJECT_SNAPSHOT,
});
register(EAuditEntity.PROJECT, EAuditAction.UPDATE, {
  snapshotFields: PROJECT_UPDATE_SNAPSHOT,
  changeFieldLabels: WORK_ENTITY_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
register(EAuditEntity.PROJECT, EAuditAction.DELETE, {
  snapshotFields: PROJECT_SNAPSHOT,
});
registerWorkEntity(EAuditEntity.KEY_ACTIVITY, WORK_ENTITY_KEY_ACTIVITY);
registerCrud(EAuditEntity.MEASURE, MEASURE_SNAPSHOT, [
  field('id', ['measureId']),
  field('name', ['measureName', 'name']),
]);

// OP Plan
register(EAuditEntity.OP_PLAN, EAuditAction.CREATE, {
  snapshotFields: OP_PLAN_TITLE_ONLY,
});
register(EAuditEntity.OP_PLAN, EAuditAction.UPDATE, {
  snapshotFields: OP_PLAN_TITLE_ONLY,
  extraDetailFields: ['updatedSections'],
  changeFieldLabels: USER_CHANGE_LABELS,
  dropChangeFields: INTERNAL_CHANGE_FIELDS,
});
const opWorkflowActions = [
  EAuditAction.SEND_FOR_REVIEW,
  EAuditAction.RECALL,
  EAuditAction.APPROVE,
  EAuditAction.REJECT,
  EAuditAction.SEND_FOR_PLATFORM_ADMIN_REVIEW,
  EAuditAction.CLEAR,
  EAuditAction.SEND_FOR_EXECUTIVE_REVIEW,
  EAuditAction.REOPEN,
];
for (const action of opWorkflowActions) {
  register(EAuditEntity.OP_PLAN, action, {
    snapshotFields: OP_PLAN_WORKFLOW_SNAPSHOT,
    extraDetailFields: ['previousStatus', 'newStatus', 'feedback'],
  });
}
register(EAuditEntity.OP_PLAN, EAuditAction.ARCHIVE, {
  snapshotFields: OP_PLAN_ARCHIVE_SNAPSHOT,
});
register(EAuditEntity.OP_PLAN, EAuditAction.UNARCHIVE, {
  snapshotFields: OP_PLAN_ARCHIVE_SNAPSHOT,
});
register(EAuditEntity.OP_PLAN, EAuditAction.DELETE, {
  snapshotFields: OP_PLAN_TITLE_ONLY,
});

// Files
for (const fileAction of [
  EAuditAction.UPLOAD,
  EAuditAction.DOWNLOAD,
  EAuditAction.DELETE,
]) {
  register(EAuditEntity.FILE, fileAction, {
    snapshotFields: FILE_DETAILS,
  });
}

// CRR
for (const crrAction of [
  EAuditAction.UPLOAD_VERSION,
  EAuditAction.DELETE_VERSION,
  EAuditAction.SET_NEW_ACTUAL_VERSION,
  EAuditAction.DOWNLOAD_VERSION,
]) {
  register(EAuditEntity.CRR, crrAction, {
    snapshotFields: CRR_VERSION_SNAPSHOT,
  });
}

register(EAuditEntity.CRR, EAuditAction.FAILED_UPLOAD_VERSION, {
  snapshotFields: CRR_FAILED_VERSION_SNAPSHOT,
});

// Progress reporting
register(EAuditEntity.PROGRESS_REPORTING, EAuditAction.COMPLETE_ACTIVITY, {
  snapshotFields: PROGRESS_COMPLETE,
  extraDetailFields: ['description'],
});

// Archiving settings
const ARCHIVING_SETTINGS_SCHEMA: TAuditLogDetailSchema = {
  omitSnapshot: true,
  changeFieldLabels: {
    archivingPeriod: 'Archiving period',
    previousValue: 'Previous value',
    newValue: 'New value',
  },
};
register(
  EAuditEntity.ARCHIVING_SETTINGS,
  EAuditAction.UPDATE,
  ARCHIVING_SETTINGS_SCHEMA,
);
register(
  EAuditEntity.ARCHIVING_SETTINGS,
  EAuditAction.UPDATE_ARCHIVING_SETTINGS,
  ARCHIVING_SETTINGS_SCHEMA,
);

// OP Plan Templates (AOP-6692). Snapshot keys are template-name based. The
// Update event's change fields are the composite "<Area> — <Type>" strings the
// template diff classifier emits, so its projection passes them through
// verbatim (no humanize) via `passthroughChangeFields`.
register(EAuditEntity.OP_PLAN_TEMPLATE, EAuditAction.CREATE, {
  snapshotFields: [field('templateName')],
});
register(EAuditEntity.OP_PLAN_TEMPLATE, EAuditAction.UPDATE, {
  snapshotFields: [field('templateName')],
  passthroughChangeFields: true,
  dropChangeFields: new Set(),
});
register(EAuditEntity.OP_PLAN_TEMPLATE, EAuditAction.DELETE, {
  snapshotFields: [field('templateName')],
});
register(EAuditEntity.OP_PLAN_TEMPLATE, EAuditAction.PUBLISH, {
  snapshotFields: [field('templateName')],
});
register(EAuditEntity.OP_PLAN_TEMPLATE, EAuditAction.UNPUBLISH, {
  snapshotFields: [field('templateName')],
});
register(EAuditEntity.OP_PLAN_TEMPLATE, EAuditAction.DUPLICATE, {
  snapshotFields: [
    field('sourceTemplateName'),
    field('status'),
    field('createdTemplateName'),
  ],
});

export function getExtrasFromProps(
  props: ISeqAuditLogProperties,
): Record<string, unknown> {
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!RESERVED_PROP_KEYS.has(key)) {
      extras[key] = value;
    }
  }
  return extras;
}

export function projectSnapshot(
  schema: TAuditLogDetailSchema | undefined,
  ctx: TProjectionContext,
): Record<string, unknown> | undefined {
  if (schema?.omitSnapshot) {
    return undefined;
  }

  const fields = schema?.snapshotFields;
  if (!fields?.length) {
    return projectFallbackSnapshot(ctx.snapshot);
  }

  const out: Record<string, unknown> = {};
  for (const spec of fields) {
    const raw = pickFirst(spec.sources ?? [spec.key], ctx);
    const value = spec.transform ? spec.transform(raw, ctx) : raw;
    if (value !== undefined && value !== null && value !== '') {
      out[spec.key] = value;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function projectFallbackSnapshot(
  snapshot: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (FALLBACK_SNAPSHOT_KEYS.has(key)) {
      out[key] = value;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export function projectChanges(
  schema: TAuditLogDetailSchema | undefined,
  changes: IAuditLogChange[] | undefined,
): IAuditLogChange[] | undefined {
  if (!changes?.length) {
    return undefined;
  }

  const drop = schema?.dropChangeFields ?? INTERNAL_CHANGE_FIELDS;
  const labels = schema?.changeFieldLabels ?? USER_CHANGE_LABELS;
  const passthrough = schema?.passthroughChangeFields ?? false;

  const formatChangeValue = (value: unknown): unknown =>
    typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;

  const projected = changes
    .filter((c) => !drop.has(c.field))
    .map((c) => ({
      field: labels[c.field] ?? (passthrough ? c.field : humanizeEnum(c.field)),
      // "Change Type" (Area × Type producers, e.g. templates) is passed through
      // verbatim; omitted entirely for producers that don't set it.
      ...(c.changeType !== undefined ? { changeType: c.changeType } : {}),
      oldValue: formatChangeValue(c.oldValue),
      newValue: formatChangeValue(c.newValue),
    }));

  return projected.length ? projected : undefined;
}

export function resolveDetailSchema(
  entityType: EAuditEntity,
  actionType: EAuditAction,
): TAuditLogDetailSchema | undefined {
  return (
    SCHEMA_REGISTRY.get(schemaKey(entityType, actionType)) ??
    SCHEMA_REGISTRY.get(`${entityType}:*`)
  );
}

export interface IProjectedAuditLogDetailsInput {
  props: ISeqAuditLogProperties;
  actor: IAuditLogActor;
}

/**
 * Builds the PDF-aligned `details` object for GET /audit-logs/:id.
 */
export function projectAuditLogDetails(
  input: IProjectedAuditLogDetailsInput,
): Record<string, unknown> {
  const { props, actor } = input;
  const entityType = props.entityType ?? EAuditEntity.USER;
  const actionType = props.actionType ?? EAuditAction.CREATE;
  const snapshot = (props.snapshot ?? {}) as Record<string, unknown>;
  const extras = getExtrasFromProps(props);

  if (
    entityType === EAuditEntity.AUTHENTICATION &&
    actionType === EAuditAction.FAILED_LOGIN
  ) {
    const reason = extras.reason ?? extras.serverError;
    if (reason !== undefined) {
      extras.serverError = reason;
    }
  }

  if (entityType === EAuditEntity.FILE) {
    // Legacy events used entityName for the filename before OP-plan summary fix.
    if (!extras.fileName && props.entityName && !extras.opPlanTitle) {
      extras.fileName = props.entityName;
    }
  }

  const ctx: TProjectionContext = {
    snapshot,
    props,
    extras,
    entityName: props.entityName,
    actionType,
    entityType,
  };

  const schema = resolveDetailSchema(entityType, actionType);

  const actionPerformedBy: Record<string, unknown> = {
    fullName: actor.fullName,
    email: actor.email,
    role: actor.role,
  };
  if (actor.designation) {
    actionPerformedBy.designation = actor.designation;
  }

  const details: Record<string, unknown> = {
    actionPerformedBy,
    dateTime: props.timestamp,
  };

  const projectedSnapshot = projectSnapshot(schema, ctx);
  if (projectedSnapshot) {
    details.snapshot = projectedSnapshot;
  }

  const projectedChanges = projectChanges(schema, props.changes);
  if (projectedChanges) {
    details.changes = projectedChanges;
  }

  if (props.previousStatus !== undefined) {
    details.previousStatus = props.previousStatus;
  }
  if (props.newStatus !== undefined) {
    details.newStatus = props.newStatus;
  }
  if (props.feedback !== undefined) {
    details.feedback = props.feedback;
  }

  const allowedExtras = new Set(schema?.extraDetailFields ?? []);
  for (const key of allowedExtras) {
    const value = extras[key];
    if (value !== undefined) {
      details[key] = value;
    }
  }

  // Archiving settings: surface previous/new from snapshot when no changes[]
  if (
    entityType === EAuditEntity.ARCHIVING_SETTINGS &&
    (actionType === EAuditAction.UPDATE ||
      actionType === EAuditAction.UPDATE_ARCHIVING_SETTINGS) &&
    !details.changes
  ) {
    const archivingChanges: IAuditLogChange[] = [];
    if ('previousValue' in snapshot || 'newValue' in snapshot) {
      archivingChanges.push({
        field: 'archivingPeriod',
        oldValue: snapshot.previousValue ?? extras.previousValue,
        newValue: snapshot.newValue ?? extras.newValue,
      });
    }
    const projected = projectChanges(schema, archivingChanges);
    if (projected) {
      details.changes = projected;
    }
  }

  return details;
}

/**
 * Projects changes for the top-level `changes` field on AuditLogDetailsDto.
 */
export function projectAuditLogChangesForResponse(
  props: ISeqAuditLogProperties,
): IAuditLogChange[] | undefined {
  const entityType = props.entityType ?? EAuditEntity.USER;
  const actionType = props.actionType ?? EAuditAction.CREATE;
  const schema = resolveDetailSchema(entityType, actionType);
  return projectChanges(schema, props.changes);
}

/**
 * API affected area slug: raw enum value, or specialized slugs (e.g. management unit).
 */
export function resolveAuditAffectedArea(
  props: ISeqAuditLogProperties,
): string {
  const entityType = props.entityType ?? EAuditEntity.USER;
  if (entityType === EAuditEntity.DEPARTMENT) {
    const snapshot = (props.snapshot ?? {}) as Record<string, unknown>;
    if (snapshot.type === EDepartmentType.MANAGEMENT_UNIT) {
      return 'management unit';
    }
  }
  if (entityType === EAuditEntity.OP_PLAN_TEMPLATE) {
    return 'operational plan template';
  }
  return entityType;
}

/** Title-case affected area slug for PDF/XLSX export columns. */
export function formatAffectedAreaLabelForExport(slug: string): string {
  if (!slug) {
    return '';
  }
  if (!slug.includes(' ')) {
    return humanizeEnum(slug);
  }
  return slug
    .split(' ')
    .map((part) => {
      if (/^[\d.]/.test(part)) {
        return part;
      }
      if (part.includes('_')) {
        return humanizeEnum(part);
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}
