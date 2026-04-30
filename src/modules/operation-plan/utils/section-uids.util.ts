import { randomUUID } from 'node:crypto';

/**
 * Helpers for assigning opaque UUID v4 `uid` strings to dynamic structures
 * inside an operation plan `sections` blob.
 *
 * Used both by:
 *  - the BE-generated default plan in `OperationPlanService.getOpPlanPreFilledFields`,
 *  - the DCR that backfills `uid`s on existing OperationPlan / OperationPlanCopy /
 *    OperationalPlanVersion documents.
 *
 * The helpers mutate input in place and return the count of fields they
 * actually wrote, so callers can report meaningful migration stats. They are
 * idempotent: a structure that already has `uid` is left untouched.
 */

type AnyRecord = Record<string, unknown>;

const isPlainObject = (value: unknown): value is AnyRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasNonEmptyStringUid = (value: AnyRecord): boolean =>
  typeof value.uid === 'string' && value.uid.length > 0;

/** Assigns a fresh UUID v4 to `obj.uid` if missing. Returns true when written. */
const ensureUid = (obj: unknown): boolean => {
  if (!isPlainObject(obj)) {
    return false;
  }
  if (hasNonEmptyStringUid(obj)) {
    return false;
  }
  obj.uid = randomUUID();
  return true;
};

/**
 * Renames a row's legacy `rowId` to `uid` (preserving the original value so any
 * comments anchored to that row keep resolving). Always removes `rowId`.
 */
const migrateRowId = (row: unknown): boolean => {
  if (!isPlainObject(row)) {
    return false;
  }
  if (typeof row.rowId !== 'string') {
    return false;
  }
  if (!hasNonEmptyStringUid(row)) {
    row.uid = row.rowId;
  }
  delete row.rowId;
  return true;
};

const assignUidsToTable = (table: unknown): number => {
  if (!isPlainObject(table)) {
    return 0;
  }
  let n = 0;
  if (ensureUid(table)) {
    n += 1;
  }
  const data = table.data;
  if (Array.isArray(data)) {
    for (const row of data) {
      if (migrateRowId(row)) {
        n += 1;
      }
      if (ensureUid(row)) {
        n += 1;
      }
    }
  }
  return n;
};

const assignUidsToObjectArray = (arr: unknown): number => {
  if (!Array.isArray(arr)) {
    return 0;
  }
  let n = 0;
  for (const item of arr) {
    if (ensureUid(item)) {
      n += 1;
    }
  }
  return n;
};

/**
 * Walks an entity array and assigns a `uid` to every node (KeyActivity,
 * SubActivity, Programme, Project, Initiative, Unit, Department, ...) and to
 * any nested array-of-objects under each node. Schemas store entity nodes as
 * opaque `[Object]` so we recurse generically rather than hardcoding child
 * field names.
 */
const assignUidsToEntitiesRecursively = (nodes: unknown): number => {
  if (!Array.isArray(nodes)) {
    return 0;
  }
  let n = 0;
  for (const node of nodes) {
    if (!isPlainObject(node)) {
      continue;
    }
    if (ensureUid(node)) {
      n += 1;
    }
    for (const value of Object.values(node)) {
      if (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((x) => isPlainObject(x))
      ) {
        n += assignUidsToEntitiesRecursively(value);
      }
    }
  }
  return n;
};

const assignUidsToWorkPrograms = (arr: unknown): number => {
  if (!Array.isArray(arr)) {
    return 0;
  }
  let n = 0;
  for (const wp of arr) {
    if (!isPlainObject(wp)) {
      continue;
    }
    if (ensureUid(wp)) {
      n += 1;
    }
    n += assignUidsToTable(wp.strategicTable);
    n += assignUidsToTable(wp.newProductsTable);
    n += assignUidsToTable(wp.fundingStrategiesTable);
  }
  return n;
};

const BUDGET_EXPENDITURE_KEYS = [
  'capital',
  'general',
  'operating',
  'serviceFee',
  'travel',
] as const;

const assignUidsToBudgetData = (budgetData: unknown): number => {
  if (!isPlainObject(budgetData)) {
    return 0;
  }
  let n = 0;
  if (ensureUid(budgetData.revenue)) {
    n += 1;
  }
  const expenditure = budgetData.expenditure;
  if (isPlainObject(expenditure)) {
    if (ensureUid(expenditure)) {
      n += 1;
    }
    for (const key of BUDGET_EXPENDITURE_KEYS) {
      if (ensureUid(expenditure[key])) {
        n += 1;
      }
    }
  }
  return n;
};

export type AssignSectionUidsResult = {
  changed: boolean;
  fieldsUpdated: number;
};

/**
 * Walks the full `sections` blob and assigns `uid`s to every dynamic structure
 * the contract calls out (content blocks, tables + rows, entities, manpower,
 * work programs, budget data). Mutates input in place. Idempotent.
 */
export const assignSectionUids = (
  sections: unknown,
): AssignSectionUidsResult => {
  if (!isPlainObject(sections)) {
    return { changed: false, fieldsUpdated: 0 };
  }
  let fieldsUpdated = 0;

  for (const sectionKey of Object.keys(sections)) {
    const section = sections[sectionKey];
    if (!isPlainObject(section)) {
      continue;
    }

    fieldsUpdated += assignUidsToObjectArray(section.content);
    fieldsUpdated += assignUidsToTable(section.table);
    fieldsUpdated += assignUidsToTable(section.keyProcessesTable);
    fieldsUpdated += assignUidsToEntitiesRecursively(section.entities);
    fieldsUpdated += assignUidsToObjectArray(section.manpower);
    fieldsUpdated += assignUidsToWorkPrograms(section.workPrograms);
    fieldsUpdated += assignUidsToBudgetData(section.budgetData);
  }

  return { changed: fieldsUpdated > 0, fieldsUpdated };
};
