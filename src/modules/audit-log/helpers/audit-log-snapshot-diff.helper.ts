import { IAuditLogChange } from '@modules/audit-log/interfaces/seq.interface';

export type TLabeledSnapshotField = {
  key: string;
  label: string;
};

export const CLUSTER_PERSONNEL_DIFF_FIELDS: TLabeledSnapshotField[] = [
  { key: 'executiveFullName', label: 'Executive' },
  { key: 'personalAssistantFullNames', label: 'Personal assistant' },
  { key: 'specialAssistantFullNames', label: 'Special assistant' },
  { key: 'delegatedAuthorityFullNames', label: 'Delegated authority' },
  { key: 'officeManagerFullNames', label: 'Office manager' },
];

export const DIVISION_PERSONNEL_DIFF_FIELDS: TLabeledSnapshotField[] = [
  { key: 'managingDirectorFullName', label: 'Managing director' },
  { key: 'personalAssistantFullNames', label: 'Personal assistant' },
  { key: 'officeManagerFullNames', label: 'Office manager' },
];

export const DEPARTMENT_PERSONNEL_DIFF_FIELDS: TLabeledSnapshotField[] = [
  { key: 'headOfDepartmentFullName', label: 'Head of department' },
  { key: 'personalAssistantFullNames', label: 'Personal assistant' },
  { key: 'officeManagerFullNames', label: 'Office manager' },
];

export const SUBSIDIARY_PERSONNEL_DIFF_FIELDS: TLabeledSnapshotField[] = [
  { key: 'subsidiaryCeoFullName', label: 'CEO' },
  { key: 'personalAssistantFullNames', label: 'Personal assistant' },
  { key: 'officeManagerFullNames', label: 'Office manager' },
];

type TUnitAuditChangeInput = {
  before: { divisionId: number | null; departmentId: number | null };
  after: { divisionId: number | null; departmentId: number | null };
  extrasBefore: Record<string, unknown>;
  extrasAfter: Record<string, unknown>;
};

function unitAssociationType(state: {
  divisionId: number | null;
  departmentId: number | null;
}): string | null {
  if (state.divisionId) {
    return 'Division';
  }
  if (state.departmentId) {
    return 'Department';
  }
  return null;
}

function unitOrgShortName(extras: Record<string, unknown>): string | null {
  const division = extras.divisionShortName;
  const department = extras.departmentShortName;
  if (typeof division === 'string' && division.trim()) {
    return division.trim();
  }
  if (typeof department === 'string' && department.trim()) {
    return department.trim();
  }
  return null;
}

/**
 * Builds the unit-specific audit change rows: the association type
 * (Division/Department), the specific Division/Department short name (label
 * follows the resulting type), and the head of unit. Each row is emitted only
 * when its value actually changed.
 */
export function buildUnitAuditChanges(
  params: TUnitAuditChangeInput,
): IAuditLogChange[] {
  const { before, after, extrasBefore, extrasAfter } = params;
  const changes: IAuditLogChange[] = [];

  const beforeType = unitAssociationType(before);
  const afterType = unitAssociationType(after);
  if (beforeType !== afterType) {
    changes.push({
      field: 'Association',
      oldValue: beforeType,
      newValue: afterType,
    });
  }

  const beforeOrg = unitOrgShortName(extrasBefore);
  const afterOrg = unitOrgShortName(extrasAfter);
  if (beforeOrg !== afterOrg) {
    const orgLabel = afterType ?? beforeType ?? 'Division/Department';
    changes.push({
      field: orgLabel,
      oldValue: beforeOrg,
      newValue: afterOrg,
    });
  }

  const beforeHead =
    typeof extrasBefore.headOfUnitFullName === 'string' &&
    extrasBefore.headOfUnitFullName.trim()
      ? extrasBefore.headOfUnitFullName.trim()
      : null;
  const afterHead =
    typeof extrasAfter.headOfUnitFullName === 'string' &&
    extrasAfter.headOfUnitFullName.trim()
      ? extrasAfter.headOfUnitFullName.trim()
      : null;
  if (beforeHead !== afterHead) {
    changes.push({
      field: 'Head of unit',
      oldValue: beforeHead,
      newValue: afterHead,
    });
  }

  return changes;
}

function orgShortNameFromExtras(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  return null;
}

export function buildDepartmentOrgAuditChanges(params: {
  extrasBefore: Record<string, unknown>;
  extrasAfter: Record<string, unknown>;
}): IAuditLogChange[] {
  const changes: IAuditLogChange[] = [];
  const beforeCluster = orgShortNameFromExtras(
    params.extrasBefore.clusterShortName,
  );
  const afterCluster = orgShortNameFromExtras(
    params.extrasAfter.clusterShortName,
  );
  if (beforeCluster !== afterCluster) {
    changes.push({
      field: 'Cluster',
      oldValue: beforeCluster,
      newValue: afterCluster,
    });
  }

  const beforeDivision = orgShortNameFromExtras(
    params.extrasBefore.divisionShortName,
  );
  const afterDivision = orgShortNameFromExtras(
    params.extrasAfter.divisionShortName,
  );
  if (beforeDivision !== afterDivision) {
    changes.push({
      field: 'Division',
      oldValue: beforeDivision,
      newValue: afterDivision,
    });
  }

  return changes;
}

export function buildDivisionOrgAuditChanges(params: {
  extrasBefore: Record<string, unknown>;
  extrasAfter: Record<string, unknown>;
}): IAuditLogChange[] {
  const beforeCluster = orgShortNameFromExtras(
    params.extrasBefore.clusterShortName,
  );
  const afterCluster = orgShortNameFromExtras(
    params.extrasAfter.clusterShortName,
  );
  if (beforeCluster === afterCluster) {
    return [];
  }

  return [
    {
      field: 'Cluster',
      oldValue: beforeCluster,
      newValue: afterCluster,
    },
  ];
}

/** Comma-separated personnel name lists (order must not affect equality). */
const MULTI_VALUE_NAME_LIST_KEYS = new Set([
  'personalAssistantFullNames',
  'specialAssistantFullNames',
  'delegatedAuthorityFullNames',
  'officeManagerFullNames',
]);

function normalizeSnapshotValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).trim();
}

/** Comma-separated work programme names from a resolved `workPrograms` relation. */
export function formatWorkProgramNames(workPrograms: unknown): string {
  if (!Array.isArray(workPrograms)) {
    return '';
  }
  return workPrograms
    .map((wp) => (wp as { name?: string } | null)?.name)
    .filter((name): name is string => typeof name === 'string' && !!name.trim())
    .join(', ');
}

/** Sorts comma-separated names so reordering does not count as a change. */
export function normalizeMultiValueNameList(value: string): string {
  if (!value.trim()) {
    return '';
  }
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .join(', ');
}

function valuesEqualForDiff(
  key: string,
  oldRaw: string,
  newRaw: string,
): boolean {
  if (MULTI_VALUE_NAME_LIST_KEYS.has(key)) {
    return (
      normalizeMultiValueNameList(oldRaw) ===
      normalizeMultiValueNameList(newRaw)
    );
  }
  return oldRaw === newRaw;
}

/**
 * Compares labeled snapshot keys and returns PDF-style change rows.
 */
export function diffLabeledSnapshots(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: TLabeledSnapshotField[],
): IAuditLogChange[] {
  const changes: IAuditLogChange[] = [];
  const seenLabels = new Set<string>();

  for (const { key, label } of fields) {
    if (seenLabels.has(label)) {
      continue;
    }
    const oldValue = normalizeSnapshotValue(before[key]);
    const newValue = normalizeSnapshotValue(after[key]);
    if (valuesEqualForDiff(key, oldValue, newValue)) {
      continue;
    }
    seenLabels.add(label);
    changes.push({
      field: label,
      oldValue: oldValue || null,
      newValue: newValue || null,
    });
  }

  return changes;
}

/**
 * Merges scalar diffChanges with personnel snapshot diffs (dedupes by field label).
 */
export function mergeAuditChanges(
  ...groups: IAuditLogChange[][]
): IAuditLogChange[] {
  const byField = new Map<string, IAuditLogChange>();
  for (const group of groups) {
    for (const change of group) {
      byField.set(change.field, change);
    }
  }
  return Array.from(byField.values());
}
