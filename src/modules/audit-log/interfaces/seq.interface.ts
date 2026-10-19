import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';

export interface SeqProperty {
  Name: string;
  Value: unknown;
}

export interface SeqEvent {
  Id: string;
  Timestamp: string;
  Level?: string;
  MessageTemplate?: string;
  RenderedMessage?: string;
  Properties?: SeqProperty[];
}

export interface IAuditLogChange {
  /** The "Change Area" — what was changed (entity field, or `Section: <name>` / `Element: <name>`). */
  field: string;
  /**
   * The "Change Type" for producers (currently OP Plan Templates) that model a
   * change as Area × Type (Add / Move / Rename / Delete / Update / …). Optional:
   * producers that only track a flat field list leave it unset.
   */
  changeType?: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface IAuditLogMetadata {
  divisionId?: number;
  departmentId?: number;
  subsidiaryId?: number;
  unitId?: number;
  clusterId?: number;
  opPlanId?: number | string;
  /**
   * AOP-6760 — a second division a Division Admin may view this log through, beyond
   * `divisionId`. Used by the Department→Division upgrade log so the former-parent
   * division's admin ("reported to their division before the upgrade") matches even
   * though the archived source department has dropped out of their `childDepartmentIds`.
   * Scalar (a department has at most one former parent) and matched by scalar equality,
   * matching every other metadata-id clause — Seq has no proven array-membership syntax
   * in this codebase.
   */
  relatedDivisionId?: number;
  // Free-form keys for entity-specific extras
  [key: string]: unknown;
}

export interface IAuditLogActor {
  id: number;
  fullName: string;
  email?: string;
  role?: string;
  designation?: string;
}

export interface ISeqAuditLogProperties {
  auditLogType?: string;
  /** Logger default meta: identifies the writing service in a shared Seq. */
  serviceName?: string;
  applicationName?: string;
  env?: string;
  actionType?: EAuditAction;
  entityType?: EAuditEntity;
  entityId?: string | number;
  entityName?: string;
  actorId?: number;
  actorFullName?: string;
  actorEmail?: string;
  actorRoles?: string[];
  metadata?: IAuditLogMetadata;
  changes?: IAuditLogChange[];
  snapshot?: Record<string, unknown>;
  previousStatus?: string;
  newStatus?: string;
  feedback?: string;
  timestamp?: string;
  /** Write-time index for Summary text search (current + previous name/title values). */
  summarySearchTerms?: string[];
  /** Space-joined summarySearchTerms for reliable Seq Contains() queries. */
  summarySearchText?: string;
  /** Humanized comma-separated actor roles for table display and search. */
  actorRoleDisplay?: string;
}

/**
 * Common writer payload used by domain services.
 */
export interface IAuditLogBasePayload {
  entityType: EAuditEntity;
  entityId: string | number;
  entityName: string;
  actor: { id: number; firstName?: string; lastName?: string; email?: string };
  actorRoles?: string[];
  metadata?: IAuditLogMetadata;
  snapshot?: Record<string, unknown>;
}

export interface IAuditLogUpdatePayload extends IAuditLogBasePayload {
  changes: IAuditLogChange[];
  /** Merged into Seq properties at write time (e.g. updatedSections for OP plan). */
  extra?: Record<string, unknown>;
}

export interface IAuditLogActionPayload extends IAuditLogBasePayload {
  actionType: EAuditAction;
  extra?: Record<string, unknown>;
}
