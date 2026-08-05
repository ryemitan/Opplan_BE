import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import {
  IAuditLogChange,
  ISeqAuditLogProperties,
} from '@modules/audit-log/interfaces/seq.interface';
import { ERole } from '@modules/user-role/enums/role.enum';

/** Fields in `changes[]` whose old values are searchable as Summary (name/title). */
export const SUMMARY_NAME_TITLE_FIELDS = new Set([
  'name',
  'title',
  'fullName',
  'shortName',
  'measureName',
  'firstName',
  'lastName',
]);

export function escapeSeqLiteral(value: string): string {
  return value.replace(/'/g, "''");
}

export function humanizeEnum(value: string): string {
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/** Display-name overrides for audit actions whose humanized enum is not the wording the product uses. */
const AUDIT_ACTION_LABEL_OVERRIDES: Partial<Record<EAuditAction, string>> = {
  [EAuditAction.SEND_FOR_PLATFORM_ADMIN_REVIEW]:
    'Send for Administrator Review',
  // AOP-6760 — spec pins the connector lowercase ("… to …"); humanizeEnum would
  // Title-case it ("Upgrade To Division").
  [EAuditAction.UPGRADE_TO_DIVISION]: 'Upgrade to Division',
  [EAuditAction.DOWNGRADE_TO_DEPARTMENT]: 'Downgrade to Department',
  [EAuditAction.DOWNGRADE_TO_UNIT]: 'Downgrade to Unit',
};

/** Human-readable label for an audit action (applies product wording overrides). */
export function formatAuditActionLabel(actionType: string): string {
  return (
    AUDIT_ACTION_LABEL_OVERRIDES[actionType as EAuditAction] ??
    humanizeEnum(actionType)
  );
}

/**
 * Human-readable actor role(s) for API and PDF. Prefers indexed display from
 * write path; falls back to humanizing enum values (no manual role map).
 */
export function formatActorRoleDisplay(
  props: Partial<
    Pick<ISeqAuditLogProperties, 'actorRoleDisplay' | 'actorRoles'>
  >,
  legacyRole?: string,
): string | undefined {
  const indexed = props.actorRoleDisplay?.trim();
  if (indexed) {
    return indexed;
  }

  if (props.actorRoles?.length) {
    return props.actorRoles.map(humanizeEnum).join(', ');
  }

  if (legacyRole?.trim()) {
    const parts = legacyRole
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
    if (parts.length) {
      return parts
        .map((r) => (r.includes('_') ? humanizeEnum(r) : r))
        .join(', ');
    }
  }

  return undefined;
}

function enumValuesMatchingTerm(
  term: string,
  enumObject: Record<string, string>,
): string[] {
  const lower = term.toLowerCase();
  return Object.values(enumObject).filter(
    (raw) =>
      raw.toLowerCase().includes(lower) ||
      humanizeEnum(raw).toLowerCase().includes(lower),
  );
}

export function buildSummarySearchTerms(
  entityName: string | undefined,
  changes?: IAuditLogChange[],
): string[] {
  const terms = new Set<string>();

  const current = entityName?.trim();
  if (current) {
    terms.add(current);
  }

  for (const change of changes ?? []) {
    if (!SUMMARY_NAME_TITLE_FIELDS.has(change.field)) {
      continue;
    }
    if (change.oldValue === null || change.oldValue === undefined) {
      continue;
    }
    const old = String(change.oldValue).trim();
    if (old) {
      terms.add(old);
    }
  }

  return [...terms];
}

export function buildSummarySearchText(terms: string[]): string {
  return terms.join(' ');
}

export function buildTextSearchOrClause(term: string): string {
  const escaped = escapeSeqLiteral(term);
  const clauses: string[] = [
    `Contains(@Properties.actorFullName, '${escaped}') ci`,
    `Contains(@Properties.actorEmail, '${escaped}') ci`,
    `Contains(@Properties.actorRoles[?], '${escaped}') ci`,
    `Contains(@Properties.actorRoleDisplay, '${escaped}') ci`,
    `Contains(@Properties.entityName, '${escaped}') ci`,
    `Contains(@Properties.summarySearchText, '${escaped}') ci`,
    `@Properties.summarySearchTerms[?] like '%${escaped}%' ci`,
    `@Properties.changes[?].oldValue like '%${escaped}%' ci`,
  ];

  for (const action of enumValuesMatchingTerm(term, EAuditAction)) {
    clauses.push(`@Properties.actionType = '${escapeSeqLiteral(action)}'`);
  }

  for (const entity of enumValuesMatchingTerm(term, EAuditEntity)) {
    clauses.push(`@Properties.entityType = '${escapeSeqLiteral(entity)}'`);
  }

  for (const role of enumValuesMatchingTerm(term, ERole)) {
    clauses.push(`@Properties.actorRoles[?] = '${escapeSeqLiteral(role)}'`);
  }

  return clauses.join(' OR ');
}

function normalizeDateStart(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00:00.000Z`;
  }
  return new Date(value).toISOString();
}

function normalizeDateEnd(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T23:59:59.999Z`;
  }
  return new Date(value).toISOString();
}

export function buildDateRangeClause(
  dateFrom?: string,
  dateTo?: string,
): string | null {
  const parts: string[] = [];

  if (dateFrom) {
    const from = escapeSeqLiteral(normalizeDateStart(dateFrom));
    parts.push(`@Timestamp >= DateTime('${from}')`);
  }

  if (dateTo) {
    const to = escapeSeqLiteral(normalizeDateEnd(dateTo));
    parts.push(`@Timestamp <= DateTime('${to}')`);
  }

  return parts.length > 0 ? parts.join(' AND ') : null;
}

export function buildActionTypesClause(
  actions: EAuditAction[] | undefined,
): string | null {
  if (!actions?.length) {
    return null;
  }
  const parts = actions.map(
    (a) => `@Properties.actionType = '${escapeSeqLiteral(a)}'`,
  );
  return `(${parts.join(' OR ')})`;
}

export function buildAffectedAreasClause(
  entities: EAuditEntity[] | undefined,
): string | null {
  if (!entities?.length) {
    return null;
  }
  const parts = entities.map(
    (e) => `@Properties.entityType = '${escapeSeqLiteral(e)}'`,
  );
  return `(${parts.join(' OR ')})`;
}

export interface AuditLogSeqFilterOptions {
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  actionTypes?: EAuditAction[];
  affectedAreas?: EAuditEntity[];
}

export function appendSearchAndDateFilters(
  conditions: string[],
  options?: AuditLogSeqFilterOptions,
): void {
  if (options?.search) {
    conditions.push(`(${buildTextSearchOrClause(options.search)})`);
  }

  const dateClause = buildDateRangeClause(options?.dateFrom, options?.dateTo);
  if (dateClause) {
    conditions.push(dateClause);
  }

  const actionClause = buildActionTypesClause(options?.actionTypes);
  if (actionClause) {
    conditions.push(actionClause);
  }

  const areaClause = buildAffectedAreasClause(options?.affectedAreas);
  if (areaClause) {
    conditions.push(areaClause);
  }
}

export function buildSummarySearchTermsFromExtra(
  entityName: string,
  extra: Record<string, unknown>,
): string[] {
  const changes = extra.changes as IAuditLogChange[] | undefined;
  return buildSummarySearchTerms(entityName, changes);
}

/**
 * Write-time search index: summary terms/text and humanized actor role display.
 */
export function applyAuditLogSearchIndexToProps(
  props: ISeqAuditLogProperties & { auditLogType: string },
  extra: Record<string, unknown>,
): void {
  const terms = buildSummarySearchTermsFromExtra(props.entityName ?? '', extra);
  if (terms.length > 0) {
    props.summarySearchTerms = terms;
    props.summarySearchText = buildSummarySearchText(terms);
  }

  if (props.actorRoles?.length) {
    props.actorRoleDisplay = props.actorRoles.map(humanizeEnum).join(', ');
  }
}

/** @deprecated Use applyAuditLogSearchIndexToProps */
export const applySummarySearchTermsToProps = applyAuditLogSearchIndexToProps;
