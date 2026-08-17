import { Table } from '@common/database/schemas/table.schema';
import { createEmptyRichText } from '@common/helpers/op.helper';

/**
 * The label key every copy-from-existing matcher compares on (AOP-6775):
 * case-insensitive exact match, tolerant of surrounding whitespace.
 */
export const normalizeLabel = (label: string): string =>
  label.trim().toLowerCase();

/**
 * Copies row data from a source plan table into a freshly materialized target
 * table, pairing columns by normalized `header` (labels are the only identity
 * that survives across templates — template-era tables key cells by template
 * column uid, legacy tables by hardcoded camelCase accessors).
 *
 * Semantics (AOP-6775 AC 3.2.4 / 3.2.6 / 4.2.2):
 *  - the target's `columns`, `label` and table `uid` are kept verbatim —
 *    structure always comes from the target template, never the source;
 *  - one output row per source row, each cell re-keyed from the paired source
 *    column's `accessorKey` to the target column's `accessorKey`;
 *  - source-only columns are dropped; target-only columns are seeded with an
 *    empty rich-text cell (the same seed materialization uses);
 *  - cell values are deep-cloned — the returned table never aliases the source
 *    document;
 *  - rows are rebuilt from target accessor keys only, so source row `uid` /
 *    legacy `rowId` keys are shed by construction. That is deliberate: row
 *    uids anchor comments, and comments are never copied — the
 *    `assignSectionUids` pass stamps fresh row uids after mapping.
 *
 * Precondition: `source` must be plain data (a lean read or `toObject()`
 * result) — `structuredClone` throws `DataCloneError` on hydrated Mongoose
 * subdocuments.
 */
export const copyTableData = (source: Table, target: Table): Table => {
  const sourceColumns = source.columns ?? [];
  const columnPairs = (target.columns ?? []).map((targetColumn) => ({
    targetColumn,
    sourceColumn:
      sourceColumns.find(
        (sourceColumn) =>
          normalizeLabel(sourceColumn.header) ===
          normalizeLabel(targetColumn.header),
      ) ?? null,
  }));

  const data = (source.data ?? []).map((sourceRow) =>
    Object.fromEntries(
      columnPairs.map(({ targetColumn, sourceColumn }) => [
        targetColumn.accessorKey,
        sourceColumn && sourceColumn.accessorKey in sourceRow
          ? structuredClone(sourceRow[sourceColumn.accessorKey])
          : createEmptyRichText(),
      ]),
    ),
  );

  return {
    ...(target.uid !== undefined ? { uid: target.uid } : {}),
    // The heading belongs to the target's own template element (AOP-6968);
    // rebuilding the table without it would blank the Key Processes label on
    // every plan copied from an existing one.
    ...(target.label !== undefined ? { label: target.label } : {}),
    columns: target.columns,
    data,
  };
};
