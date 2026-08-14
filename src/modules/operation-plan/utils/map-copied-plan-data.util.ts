import { SectionTable, Table } from '@common/database/schemas/table.schema';
import { ESectionContentType } from '@common/enums/operation-plan.enum';
import { copyBudgetValues } from '@modules/operation-plan/utils/copy-budget-values.util';
import {
  copyTableData,
  normalizeLabel,
} from '@modules/operation-plan/utils/copy-table-data.util';
import { MaterializedSection } from '@modules/operation-plan/utils/materialize-template.util';
import {
  findSectionsWith,
  getBudgetSection,
  getKeyProcessesSection,
  getManpowerSection,
  getWorkProgramsSection,
  SectionsLike,
} from '@modules/operation-plan/utils/section-access.util';
import {
  ISectionStructureRef,
  TSectionTableKind,
  TStructureReference,
} from '@modules/operation-plan/utils/source-structure-reference.util';
import { BudgetData } from '@common/database/schemas/budget-data.schema';
import { IBudgetTree } from '@modules/operation-plan/interfaces/budget-tree.interface';

/**
 * A section `content[]` entry as the mapper sees it. `Section.content` is
 * typed as a singular `Content` in the schema but stored as an array — the
 * mapper works on this structural view of the array elements.
 */
interface IMappableContent {
  uid?: string;
  type: ESectionContentType;
  value: object;
}

/** Structural view of a section, valid for both `Section` and `MaterializedSection`. */
interface IMappableSection {
  order?: number | null;
  templateSectionUid?: string | null;
  content?: IMappableContent[];
  table?: Table;
  tables?: SectionTable[];
  keyProcessesTable?: Table;
  budgetData?: unknown;
  manpower?: unknown[];
  workPrograms?: IWorkProgramRowLike[] | null;
  entities?: unknown[];
}

interface ITableLike {
  uid?: string;
  columns?: unknown[];
  data?: Record<string, unknown>[];
}

/** A section table paired with the kind that decides how it maps. */
type ITableWithKind = Table & { kind: TSectionTableKind };

/** Structural view of a work-programme row (template-era and legacy alike). */
interface IWorkProgramRowLike {
  name?: string;
  strategicTable?: ITableLike;
  newProductsTable?: ITableLike;
  fundingStrategiesTable?: ITableLike;
  // Configurable (2027+) pillar tables (AOP-6181); matched to the target by uid.
  tables?: ITableLike[];
}

export interface IMapCopiedPlanDataInput {
  /** Freshly materialized target sections (mutated in place). */
  targetSections: Record<string, MaterializedSection>;
  /** Structure reference of the TARGET template (never null). */
  targetRef: TStructureReference;
  /** The source plan's sections (plain data — a lean read or `toObject()` result). */
  sourceSections: SectionsLike;
  /**
   * Structure reference of the source plan's template (or the legacy
   * reference). `null` = unknown source structure (defensive): non-unique
   * content mapping and the risks-table pair are skipped; the reference-free
   * unique elements (Budget, Key Processes, Manpower, Work Programmes) still
   * map presence-based.
   */
  sourceRef: TStructureReference | null;
  /**
   * The source plan's manpower rows AFTER unit/job-title actualization
   * (async I/O owned by the service). Assigned only when both plans carry a
   * manpower section.
   */
  actualizedManpower: Record<string, unknown>[];
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Recursively removes `uid` / legacy `rowId` keys (in place) from copied
 * structures. Deliberate: uids anchor comments, comments are never copied
 * (AC 6), and the `assignSectionUids` pass stamps fresh ones after mapping.
 */
const stripUids = (value: unknown): void => {
  if (Array.isArray(value)) {
    value.forEach(stripUids);
    return;
  }
  if (isPlainObject(value)) {
    delete value.uid;
    delete value.rowId;
    Object.values(value).forEach(stripUids);
  }
};

const cloneRowsWithoutUids = (
  rows: Record<string, unknown>[],
): Record<string, unknown>[] => {
  const cloned = structuredClone(rows);
  stripUids(cloned);
  return cloned;
};

/**
 * A section's mapping position: explicit `order` when set, else the legacy
 * key's numeric suffix (`section1`…`section8`).
 */
const sectionPosition = (key: string, section: IMappableSection): number => {
  if (section.order != null) {
    return section.order;
  }
  const legacyMatch = /^section(\d+)$/.exec(key);
  return legacyMatch ? Number(legacyMatch[1]) : Number.MAX_SAFE_INTEGER;
};

interface IOrderedSection {
  key: string;
  section: IMappableSection;
  ref: ISectionStructureRef;
}

/**
 * Enumerates sections that have a resolvable structure reference, ordered for
 * positional pairing. Sections WITHOUT a reference entry (e.g. the deprecated
 * legacy `section5`) are excluded from pairing entirely, so they neither shift
 * positions nor contribute content.
 */
const orderedSectionsWithRef = (
  sections: SectionsLike,
  reference: TStructureReference,
): IOrderedSection[] =>
  findSectionsWith(sections, () => true)
    .map(({ key, section }) => {
      const mappable = section as unknown as IMappableSection;
      const ref = reference.get(mappable.templateSectionUid ?? key) ?? null;
      return ref ? { key, section: mappable, ref } : null;
    })
    .filter((entry): entry is IOrderedSection => entry !== null)
    .sort(
      (a, b) =>
        sectionPosition(a.key, a.section) - sectionPosition(b.key, b.section),
    );

const contentEntries = (section: IMappableSection): IMappableContent[] =>
  (section.content as IMappableContent[] | undefined) ?? [];

const slotsForType = (
  ref: ISectionStructureRef,
  type: ESectionContentType,
): ISectionStructureRef['subsectionSlots'] =>
  type === ESectionContentType.SUBSECTION
    ? ref.subsectionSlots
    : ref.descriptionSlots;

const MAPPED_CONTENT_TYPES = [
  ESectionContentType.SUBSECTION,
  ESectionContentType.DESCRIPTION,
] as const;

/**
 * Maps one positionally paired section: Nth-of-type positional content
 * matching with the predefined-text-wins rule (AC 4.2), user-added recreation
 * above the "+ Add Field" marker (AC 5), and the positional custom-table pair
 * (AC 4.2.2).
 */
const mapPairedSection = (source: IOrderedSection, target: IOrderedSection) => {
  const sourceContent = contentEntries(source.section);
  const targetContent = contentEntries(target.section);

  const userAdded: IMappableContent[] = [];
  const perTypeIndex = new Map<ESectionContentType, number>();

  for (const entry of sourceContent) {
    if (!MAPPED_CONTENT_TYPES.includes(entry.type as never)) {
      continue;
    }
    const index = perTypeIndex.get(entry.type) ?? 0;
    perTypeIndex.set(entry.type, index + 1);

    const sourceSlotCount = slotsForType(source.ref, entry.type).length;
    if (index >= sourceSlotCount) {
      // Beyond the template-defined prefix for this type → user-added.
      userAdded.push(entry);
      continue;
    }

    // Template-defined: copy into the same-index target slot of this type,
    // unless the target slot carries configured predefined text (it wins).
    const targetSlots = slotsForType(target.ref, entry.type);
    if (index >= targetSlots.length || targetSlots[index].hasPredefinedText) {
      continue;
    }
    const targetEntry = targetContent
      .filter((candidate) => candidate.type === entry.type)
      .at(index);
    if (targetEntry) {
      targetEntry.value = structuredClone(entry.value);
    }
  }

  if (userAdded.length > 0) {
    const recreated = userAdded.map((entry) => ({
      type: entry.type,
      value: structuredClone(entry.value),
    }));
    const content = (target.section.content ??= []);
    const markerIndex = content.findIndex(
      (entry) => entry.type === ESectionContentType.ADD_FIELD,
    );
    if (markerIndex === -1) {
      content.push(...recreated);
    } else {
      content.splice(markerIndex, 0, ...recreated);
    }
  }

  // Positional custom tables, paired in order (AOP-6971). Risks & Mitigants is
  // excluded here — it is unique per plan and maps across sections below.
  const sourceTables = plainTables(source.section, source.ref);
  const targetTables = plainTables(target.section, target.ref);

  targetTables.forEach((targetTable, index) => {
    const sourceTable = sourceTables[index];
    if (!sourceTable || (sourceTable.data?.length ?? 0) === 0) {
      return;
    }
    writeTableRows(
      target.section,
      targetTable,
      copyTableData(sourceTable, targetTable),
    );
  });
};

/**
 * A section's custom tables, in order. `tables[]` is the source of truth and
 * describes its own kinds; a document that predates it carries the single
 * `table` field, whose kind only the structure reference knows — that is the
 * one thing the reference is still needed for.
 */
const sectionTables = (
  section: IMappableSection,
  ref?: ISectionStructureRef,
): ITableWithKind[] => {
  if (section.tables?.length) {
    return section.tables.map((table) => ({ ...table, kind: table.kind }));
  }
  return section.table
    ? [{ ...section.table, kind: ref?.tableKind ?? 'table' }]
    : [];
};

/** The plain (non-Risks) custom tables of a section, in order. */
const plainTables = (
  section: IMappableSection,
  ref?: ISectionStructureRef,
): ITableWithKind[] =>
  sectionTables(section, ref).filter((table) => table.kind === 'table');

/**
 * Writes copied rows onto the target table in place. Only the rows move —
 * `uid`, `columns`, `label`, `required` and `kind` always come from the target
 * template, exactly as {@link copyTableData} guarantees. Updates whichever
 * field actually holds the table, so a legacy target (single `table`) and a
 * current one (`tables[]`) are both written correctly.
 */
const writeTableRows = (
  section: IMappableSection,
  targetTable: ITableWithKind,
  copied: Table,
): void => {
  const entry = section.tables?.find((table) => table.uid === targetTable.uid);
  if (entry) {
    entry.data = copied.data;
    return;
  }
  if (section.table) {
    section.table = copied;
  }
};

/** The single section owning a table of the given kind. */
const findTableSectionByKind = (
  sections: SectionsLike,
  reference: TStructureReference,
  kind: Exclude<TSectionTableKind, null>,
): { section: IMappableSection; table: ITableWithKind } | null => {
  for (const { section } of findSectionsWith(
    sections,
    (section) => section.table != null || !!section.tables?.length,
  )) {
    const mappable = section as unknown as IMappableSection;
    const ref = reference.get(mappable.templateSectionUid ?? '');
    const table = sectionTables(mappable, ref).find(
      (candidate) => candidate.kind === kind,
    );
    if (table) {
      return { section: mappable, table };
    }
  }
  return null;
};

/**
 * Copies a source plan's data into a freshly materialized target plan
 * (AOP-6775). Pure and synchronous — the service supplies all I/O (source
 * document, both structure references, actualized manpower rows). Mutates
 * `targetSections` in place; the caller re-runs `assignSectionUids` /
 * `assignSectionIdentity` afterwards to stamp uids on recreated entries and
 * copied rows.
 *
 * Unique elements (Budget, Key Processes, Risks & Mitigants, Manpower, Work
 * Programmes) match by presence, regardless of section position (AC 3.7);
 * non-unique content matches positionally within positionally paired sections
 * (AC 4). OP Plan Elements are never copied (AC 3.2.1). Empty source tables
 * are skipped so the target keeps its materialized seed row.
 *
 * Precondition: `sourceSections` must be plain data (lean/`toObject()`) —
 * `structuredClone` throws on hydrated Mongoose subdocuments.
 */
export const mapCopiedPlanData = (input: IMapCopiedPlanDataInput): void => {
  const { targetSections, targetRef, sourceSections, sourceRef } = input;

  // ── Non-unique elements: positional section pairing ──────────────────────
  if (sourceRef) {
    const orderedSource = orderedSectionsWithRef(sourceSections, sourceRef);
    const orderedTarget = orderedSectionsWithRef(targetSections, targetRef);
    const pairCount = Math.min(orderedSource.length, orderedTarget.length);
    for (let index = 0; index < pairCount; index += 1) {
      mapPairedSection(orderedSource[index], orderedTarget[index]);
    }
  }

  // ── Unique elements: presence-based, section-location-agnostic ───────────

  const sourceBudget = getBudgetSection(sourceSections);
  const targetBudget = getBudgetSection(targetSections);
  if (sourceBudget?.section.budgetData && targetBudget?.section.budgetData) {
    copyBudgetValues(
      sourceBudget.section.budgetData as BudgetData,
      targetBudget.section.budgetData as unknown as IBudgetTree,
    );
  }

  const sourceKeyProcesses = getKeyProcessesSection(sourceSections);
  const targetKeyProcesses = getKeyProcessesSection(targetSections);
  if (
    sourceKeyProcesses?.section.keyProcessesTable &&
    targetKeyProcesses?.section.keyProcessesTable &&
    (sourceKeyProcesses.section.keyProcessesTable.data?.length ?? 0) > 0
  ) {
    targetKeyProcesses.section.keyProcessesTable = copyTableData(
      sourceKeyProcesses.section.keyProcessesTable,
      targetKeyProcesses.section.keyProcessesTable,
    );
  }

  // Risks & Mitigants is unique per plan, so it maps across sections rather
  // than positionally. A `tables[]` entry names its own kind; a legacy document
  // needs the structure reference to tell its single table apart from a plain
  // one, so that path still requires both references.
  if (sourceRef) {
    const sourceRisks = findTableSectionByKind(
      sourceSections,
      sourceRef,
      'risksMitigants',
    );
    const targetRisks = findTableSectionByKind(
      targetSections,
      targetRef,
      'risksMitigants',
    );
    if (
      sourceRisks &&
      targetRisks &&
      (sourceRisks.table.data?.length ?? 0) > 0
    ) {
      writeTableRows(
        targetRisks.section,
        targetRisks.table,
        copyTableData(sourceRisks.table, targetRisks.table),
      );
    }
  }

  const sourceManpower = getManpowerSection(sourceSections);
  const targetManpower = getManpowerSection(targetSections);
  if (sourceManpower && targetManpower) {
    (targetManpower.section as unknown as IMappableSection).manpower =
      cloneRowsWithoutUids(input.actualizedManpower);
  }

  const sourceWorkPrograms = getWorkProgramsSection(sourceSections);
  const targetWorkPrograms = getWorkProgramsSection(targetSections);
  if (sourceWorkPrograms && targetWorkPrograms) {
    mapWorkProgrammes(
      (sourceWorkPrograms.section as unknown as IMappableSection)
        .workPrograms ?? [],
      (targetWorkPrograms.section as unknown as IMappableSection)
        .workPrograms ?? [],
    );
  }

  // OP Plan Elements (`entities`) are deliberately untouched: the target
  // keeps its materialized empty hierarchy (AC 3.2.1).
};

const WORK_PROGRAMME_TABLE_FIELDS = [
  'strategicTable',
  'newProductsTable',
  'fundingStrategiesTable',
] as const;

/**
 * Work Programmes (AC 3.2.5): programmes matched by name (case-insensitive);
 * plan-side programme tables are fixed in code (identical hardcoded row
 * accessors in both eras), so the copy is the three tables' `data` arrays.
 * Each copied table becomes a FRESH object — the materialized rows share
 * table object identity by design, so in-place mutation would leak one
 * programme's data into the others. Source-only programmes are dropped;
 * target-only rows keep their empty seeds.
 */
const mapWorkProgrammes = (
  sourceRows: IWorkProgramRowLike[],
  targetRows: IWorkProgramRowLike[],
): void => {
  for (const targetRow of targetRows) {
    const sourceRow = sourceRows.find(
      (candidate) =>
        normalizeLabel(candidate.name ?? '') ===
        normalizeLabel(targetRow.name ?? ''),
    );
    if (!sourceRow) {
      continue;
    }

    for (const tableField of WORK_PROGRAMME_TABLE_FIELDS) {
      const sourceTable = sourceRow[tableField];
      const targetTable = targetRow[tableField];
      if (!sourceTable?.data?.length || !targetTable) {
        continue;
      }
      targetRow[tableField] = {
        ...targetTable,
        data: cloneRowsWithoutUids(sourceTable.data),
      };
    }

    // Configurable (2027+) pillar tables (AOP-6181): matched by stable `uid`
    // rather than the fixed legacy field names. A target table with no
    // uid-matched source (or an empty source) keeps its materialized seed.
    if (Array.isArray(targetRow.tables)) {
      const sourceTables = Array.isArray(sourceRow.tables)
        ? sourceRow.tables
        : [];
      targetRow.tables = targetRow.tables.map((targetTable) => {
        const sourceTable = sourceTables.find(
          (candidate) => !!candidate.uid && candidate.uid === targetTable.uid,
        );
        if (!sourceTable?.data?.length) {
          return targetTable;
        }
        return {
          ...targetTable,
          data: cloneRowsWithoutUids(sourceTable.data),
        };
      });
    }
  }
};
