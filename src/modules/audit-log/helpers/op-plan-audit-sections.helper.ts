import { humanizeEnum } from '@modules/audit-log/helpers/audit-log-search.helper';
import { isEqual } from 'lodash';

/** Normalize Mongoose Map or plain object sections for deep comparison. */
export function normalizeOpPlanSections(
  sections: unknown,
): Record<string, unknown> {
  if (!sections) {
    return {};
  }
  if (sections instanceof Map) {
    return Object.fromEntries(sections.entries());
  }
  if (typeof sections === 'object' && !Array.isArray(sections)) {
    return sections as Record<string, unknown>;
  }
  return {};
}

function sectionDisplayLabel(key: string, section: unknown): string {
  if (section && typeof section === 'object' && section !== null) {
    const title = (section as { title?: string }).title;
    if (typeof title === 'string' && title.trim()) {
      return title.trim();
    }
  }
  return humanizeEnum(key);
}

/**
 * Returns comma-separated section titles (or humanized keys) that changed between
 * before/after snapshots. When `keysToCheck` is provided (e.g. keys from the
 * update request body), only those sections are compared.
 */
export function collectChangedOpPlanSectionLabels(
  beforeSections: unknown,
  afterSections: unknown,
  keysToCheck?: string[],
): string | undefined {
  const before = normalizeOpPlanSections(beforeSections);
  const after = normalizeOpPlanSections(afterSections);
  const keys = keysToCheck?.length
    ? keysToCheck
    : [...new Set([...Object.keys(before), ...Object.keys(after)])];

  const labels: string[] = [];
  for (const key of keys) {
    if (!isEqual(before[key], after[key])) {
      labels.push(sectionDisplayLabel(key, after[key] ?? before[key]));
    }
  }

  if (!labels.length) {
    return undefined;
  }
  return [...labels].sort((a, b) => a.localeCompare(b)).join(', ');
}
