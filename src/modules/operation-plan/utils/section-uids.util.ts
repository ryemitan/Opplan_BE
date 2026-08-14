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

/**
 * Stamps uids across a section's `tables[]` (AOP-6971) — the table object and
 * each of its rows. `tables[0]` shares its row objects with the legacy `table`
 * field on a freshly materialized plan, and `ensureUid` is idempotent, so a
 * shared row is stamped once and both views report the same uid.
 */
const assignUidsToSectionTables = (arr: unknown): number => {
  if (!Array.isArray(arr)) {
    return 0;
  }
  let n = 0;
  for (const table of arr) {
    n += assignUidsToTable(table);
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
    // Legacy (2024–2026) fixed tables …
    n += assignUidsToTable(wp.strategicTable);
    n += assignUidsToTable(wp.newProductsTable);
    n += assignUidsToTable(wp.fundingStrategiesTable);
    // … and the configurable (2027+) pillar tables (AOP-6181).
    if (Array.isArray(wp.tables)) {
      for (const table of wp.tables) {
        n += assignUidsToTable(table);
      }
    }
  }
  return n;
};

/** Stamps `uid`s on an array of budget leaf fields. */
const assignUidsToBudgetFields = (fields: unknown): number => {
  if (!Array.isArray(fields)) {
    return 0;
  }
  let n = 0;
  for (const field of fields) {
    if (ensureUid(field)) {
      n += 1;
    }
  }
  return n;
};

/** Stamps `uid`s on budget groups, descending into nested sub-groups. */
const assignUidsToBudgetGroups = (groups: unknown): number => {
  if (!Array.isArray(groups)) {
    return 0;
  }
  let n = 0;
  for (const group of groups) {
    if (!isPlainObject(group)) {
      continue;
    }
    if (ensureUid(group)) {
      n += 1;
    }
    n += assignUidsToBudgetFields(group.fields);
    n += assignUidsToBudgetGroups(group.groups);
  }
  return n;
};

/**
 * Stamps `uid`s across the generalized budget tree: the tree itself, each
 * category, and every field/group (recursively) within. Idempotent.
 */
const assignUidsToBudgetData = (budgetData: unknown): number => {
  if (!isPlainObject(budgetData)) {
    return 0;
  }
  let n = 0;
  if (ensureUid(budgetData)) {
    n += 1;
  }
  const categories = budgetData.categories;
  if (Array.isArray(categories)) {
    for (const category of categories) {
      if (!isPlainObject(category)) {
        continue;
      }
      if (ensureUid(category)) {
        n += 1;
      }
      n += assignUidsToBudgetFields(category.fields);
      n += assignUidsToBudgetGroups(category.groups);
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
    fieldsUpdated += assignUidsToSectionTables(section.tables);
    fieldsUpdated += assignUidsToTable(section.keyProcessesTable);
    fieldsUpdated += assignUidsToEntitiesRecursively(section.entities);
    fieldsUpdated += assignUidsToObjectArray(section.manpower);
    fieldsUpdated += assignUidsToWorkPrograms(section.workPrograms);
    fieldsUpdated += assignUidsToBudgetData(section.budgetData);
  }

  return { changed: fieldsUpdated > 0, fieldsUpdated };
};

/** Trailing integer of a legacy section key, e.g. `section3` -> `3`. */
const SECTION_ORDER_FROM_KEY = /(\d+)$/;

/**
 * Assigns the **section-object-level** `uid` (UUID v4) and `order` to every
 * section in the `sections` blob. Distinct from {@link assignSectionUids},
 * which stamps the *child* structures (content, tables, entities, ...) and
 * leaves the section object itself untouched. Mutates input in place.
 *
 * - `uid`: filled only when missing — **never regenerated**. Cross-section
 *   references (e.g. an entity's `keyProcesses` pointing at a Key Processes
 *   row uid) depend on uid stability, so regenerating would orphan them.
 * - `order`: filled only when missing — **an existing `order` (incl. `0`) is
 *   never overwritten**. So reordering (e.g. a `section2`-keyed section placed
 *   at position 4) is fully respected: position is owned by `order`, not by the
 *   map key.
 *
 * `order` is the render-position source of truth. For **dynamic/template**
 * plans it is set explicitly by the template/creation flow — NOT inferred here.
 * The numeric-key-suffix derivation below is purely a **legacy backfill
 * heuristic**: every pre-template plan uses `section1..section8` keys whose
 * suffix equals their current position, so the suffix reproduces today's order
 * exactly. The non-numeric fallback (`index + 1`) is only a last-resort safety
 * net for the anomalous case of a dynamic section reaching this helper without
 * an `order`; it is never the intended way dynamic plans get their order.
 *
 * Idempotent.
 */
export const assignSectionIdentity = (
  sections: unknown,
): AssignSectionUidsResult => {
  if (!isPlainObject(sections)) {
    return { changed: false, fieldsUpdated: 0 };
  }
  let fieldsUpdated = 0;

  Object.keys(sections).forEach((sectionKey, index) => {
    const section = sections[sectionKey];
    if (!isPlainObject(section)) {
      return;
    }

    if (ensureUid(section)) {
      fieldsUpdated += 1;
    }

    if (section.order === undefined || section.order === null) {
      const match = SECTION_ORDER_FROM_KEY.exec(sectionKey);
      section.order = match ? Number(match[1]) : index + 1;
      fieldsUpdated += 1;
    }
  });

  return { changed: fieldsUpdated > 0, fieldsUpdated };
};
