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

/**
 * Derives changed section labels from structural diff paths (as produced by
 * `compareObjects`, which already ignores volatile keys like `_id`/`uid`).
 * Paths look like `sections.<key>.entities.0.name` — `<key>` is `section4` for
 * legacy plans, an opaque uid for template-driven ones; only the top-level
 * section key is extracted (key-agnostic) and mapped to its display title.
 */
export function collectChangedSectionLabelsFromDiffs(
  diffs: { path?: string }[] | undefined,
  beforeSections: unknown,
  afterSections: unknown,
): string | undefined {
  if (!diffs?.length) {
    return undefined;
  }
  const before = normalizeOpPlanSections(beforeSections);
  const after = normalizeOpPlanSections(afterSections);

  const changedKeys = new Set<string>();
  for (const diff of diffs) {
    const path = diff?.path;
    if (typeof path !== 'string') {
      continue;
    }
    const match = /^sections\.([^.]+)/.exec(path);
    if (match?.[1]) {
      changedKeys.add(match[1]);
    }
  }

  if (!changedKeys.size) {
    return undefined;
  }

  const labels = [...changedKeys].map((key) =>
    sectionDisplayLabel(key, after[key] ?? before[key]),
  );

  return labels.sort((a, b) => a.localeCompare(b)).join(', ');
}
