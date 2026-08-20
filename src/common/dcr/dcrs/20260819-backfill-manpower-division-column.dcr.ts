import { randomUUID } from 'crypto';
import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { MANPOWER_DIVISION_DEPARTMENT_COLUMN_LABEL } from '@modules/op-plan-template/utils/default-template-structure.util';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';

/**
 * The templates the default-template migration seeded (20260720) — the only ones
 * the template pass touches. An admin-authored template's Manpower columns are
 * the admin's own arrangement, not something to rewrite.
 */
const SEEDED_TEMPLATE_NAMES = [
  'Standard Template',
  'Template for 2024',
  'Template for 2025',
  'Template for 2026',
];

/** Position the column takes on a seeded template, matching the legacy table. */
const DIVISION_DEPARTMENT_INDEX = 1;

/** A stored template section/item/column, as loosely typed as the document. */
export type StoredColumn = {
  uid?: unknown;
  label?: unknown;
  mandatory?: unknown;
};
type StoredItem = { type?: unknown; columns?: unknown };
type StoredSection = { items?: unknown };

/** A plan section, as `.lean()` hands it back. Exported for the unit tests. */
export type PlanSection = {
  manpowerTable?: { columns?: unknown; [key: string]: unknown };
};

/** The Division/Department column of a template, with where it sits. */
type TemplateColumn = { column: StoredColumn; index: number };

/**
 * AOP-7080 bugfix — give the migrated templates, and the plans made from them,
 * their Manpower Division/Department column.
 *
 * Background: the legacy hardcoded Manpower table renders seven columns, the
 * second of which is the unit's parent Division/Department. The default blueprint
 * (`buildDefaultTemplateStructure`) seeded only the other six, so the Standard
 * Template and the three year templates show a six-column table that does not
 * match the structure they were migrated from — and every OP plan materialized
 * from them copied those six columns onto its own sections.
 *
 * The blueprint now seeds the column, but the seeding DCRs already ran on every
 * environment (the runner records their keys and never retries), so this runs in
 * two passes.
 *
 * **Templates.** The Manpower Table element is a template-wide singleton, so it
 * is located by type with no positional guessing, and the column is inserted
 * only when no column already carries the label. Every other column keeps its
 * uid, label and order.
 *
 * **Plans.** A plan stores the columns it was materialized with, so one created
 * before the template pass keeps rendering six. Each plan is aligned with its
 * own template: the column is copied verbatim — uid included, so plan and
 * template agree on the identity the builder writes back — and inserted at the
 * index it holds on the template. Only that one column is touched; the plan's
 * other columns are left exactly as materialized, so a template edited after the
 * plan was created does not get replayed onto it here. A plan whose template has
 * no such column (an admin-authored template that never had one) is left alone,
 * and so is a section with no `manpowerTable` at all — that plan predates stored
 * columns entirely and the builder renders its own predefined set, which now
 * carries the column.
 *
 * The plan pass covers OperationPlan, OperationPlanCopy and
 * OperationalPlanVersion. Copies matter because publishing one overwrites the
 * main document's sections, which would undo the fix. Versions are included —
 * unlike 20260815, which left read-only history alone for a cosmetic label —
 * because the column is structural: a snapshot rendered against its template
 * would be a column short, and every value the column needs (the unit's
 * association) is already in the snapshot, so it renders the history it recorded
 * rather than a blank.
 *
 * Idempotent throughout: presence of the label is what gates every write, so a
 * re-run and a post-fix document are both no-ops.
 */
export const DCR_20260819_BACKFILL_MANPOWER_DIVISION_COLUMN = {
  key: '20260819-BACKFILL-MANPOWER-DIVISION-COLUMN',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260819-BACKFILL-MANPOWER-DIVISION-COLUMN',
      );

      const templateRepository = app.get(OpPlanTemplateRepository);

      for (const name of SEEDED_TEMPLATE_NAMES) {
        const template = await templateRepository.findByName(name);
        if (!template) {
          logger.log('DCR', `${name} not found, skipping.`);
          continue;
        }

        const sections = (template.sections ??
          []) as unknown as StoredSection[];
        const element = findManpowerTableElement(sections);

        if (!element) {
          logger.log('DCR', `${name} has no Manpower Table element, skipping.`);
          continue;
        }

        const columns = Array.isArray(element.columns)
          ? (element.columns as StoredColumn[])
          : [];

        if (hasDivisionDepartmentColumn(columns)) {
          logger.log(
            'DCR',
            `${name} already carries the Division/Department column, skipping.`,
          );
          continue;
        }

        element.columns = [
          ...columns.slice(0, DIVISION_DEPARTMENT_INDEX),
          {
            uid: randomUUID(),
            label: MANPOWER_DIVISION_DEPARTMENT_COLUMN_LABEL,
            mandatory: true,
          },
          ...columns.slice(DIVISION_DEPARTMENT_INDEX),
        ];

        await templateRepository.updateById(template.id, {
          sections: sections as unknown as Record<string, unknown>[],
        });

        logger.log(
          'DCR',
          `Added the Division/Department Manpower column to ${name}.`,
        );
      }

      // ---- Plans, copies and version snapshots ----------------------------

      const collections = [
        { repo: app.get(OperationPlanRepository), type: 'operationPlans' },
        {
          repo: app.get(OperationPlanCopyRepository),
          type: 'operationPlanCopies',
        },
        {
          repo: app.get(OperationalPlanVersionRepository),
          type: 'operationPlanVersions',
        },
      ] as const;

      // One fetch per template, not per plan.
      const templateCache = new Map<string, TemplateColumn | null>();
      const missingTemplates = new Set<string>();
      const templatesWithoutColumn = new Set<string>();

      const loadTemplateColumn = async (
        templateId: string,
      ): Promise<TemplateColumn | null> => {
        if (!templateCache.has(templateId)) {
          const template = await templateRepository.findById(templateId);
          if (!template) {
            missingTemplates.add(templateId);
            templateCache.set(templateId, null);
          } else {
            const found = findDivisionDepartmentColumn(
              (template.sections ?? []) as unknown as StoredSection[],
            );
            if (!found) {
              templatesWithoutColumn.add(templateId);
            }
            templateCache.set(templateId, found);
          }
        }

        return templateCache.get(templateId) ?? null;
      };

      const failures: Array<{ id: string; type: string; error: string }> = [];

      for (const { repo, type } of collections) {
        const model = (repo as unknown as { model: Model<unknown> }).model;
        let processed = 0;
        let modified = 0;
        let sectionsFixed = 0;

        // Only template-driven documents can be affected; a legacy plan
        // (`templateId` null or absent) never went through materialization and
        // renders the hardcoded table, which always had the column.
        const cursor = model
          .find({ templateId: { $ne: null } })
          .lean()
          .cursor();

        for await (const doc of cursor) {
          processed += 1;
          const rawId = (doc as { _id: unknown })._id;
          const documentId = String(rawId);

          try {
            const templateColumn = await loadTemplateColumn(
              String((doc as { templateId?: unknown }).templateId),
            );
            if (!templateColumn) continue;

            const sections = (doc as { sections?: Record<string, PlanSection> })
              .sections;
            if (!sections) continue;

            const fixed = backfillPlanSections(sections, templateColumn);
            if (fixed === 0) continue;

            await model.updateOne(
              { _id: rawId },
              { $set: { sections } },
              { runValidators: false },
            );
            modified += 1;
            sectionsFixed += fixed;
          } catch (error) {
            failures.push({
              id: documentId,
              type,
              error: (error as Error).message,
            });
          }
        }

        logger.log(
          'DCR',
          `[${type}] Processed: ${processed}, modified: ${modified}, sections backfilled: ${sectionsFixed}`,
        );
      }

      for (const templateId of missingTemplates) {
        logger.error(
          'DCR',
          `Template ${templateId} not found — documents referencing it were skipped.`,
        );
      }

      if (templatesWithoutColumn.size > 0) {
        logger.log(
          'DCR',
          `${templatesWithoutColumn.size} template(s) carry no ` +
            `Division/Department column; their plans were left alone: ` +
            `${[...templatesWithoutColumn].join(', ')}`,
        );
      }

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260819-BACKFILL-MANPOWER-DIVISION-COLUMN] ${failures.length} doc(s) failed:`,
        );
        for (const failure of failures) {
          logger.error(
            'DCR',
            `  - ${failure.type}#${failure.id}: ${failure.error}`,
          );
        }
        throw new Error(
          `20260819-BACKFILL-MANPOWER-DIVISION-COLUMN failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log(
        'DCR',
        '20260819-BACKFILL-MANPOWER-DIVISION-COLUMN completed.',
      );
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260819-BACKFILL-MANPOWER-DIVISION-COLUMN',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/**
 * The template's Manpower Table element — a singleton across the whole template
 * (enforced at the service layer), so the first match is the only one. Returned
 * by reference: the caller mutates it in place and writes the whole `sections`
 * array back, preserving every other identity.
 *
 * Exported for the unit tests.
 */
export const findManpowerTableElement = (
  sections: StoredSection[],
): StoredItem | null => {
  for (const section of Array.isArray(sections) ? sections : []) {
    const items = Array.isArray(section?.items)
      ? (section.items as StoredItem[])
      : [];
    const element = items.find(
      (item) => item?.type === ETemplateItemType.MANPOWER_TABLE,
    );
    if (element) {
      return element;
    }
  }

  return null;
};

/**
 * Whether the column set already has the column. Matched on the trimmed label —
 * the column is predefined and locked against rename in the builder, so the
 * label is its identity; the uid is generated per seeding run and says nothing.
 *
 * Exported for the unit tests.
 */
export const hasDivisionDepartmentColumn = (columns: StoredColumn[]): boolean =>
  columns.some(
    (column) =>
      typeof column?.label === 'string' &&
      column.label.trim() === MANPOWER_DIVISION_DEPARTMENT_COLUMN_LABEL,
  );

/**
 * A template's Division/Department Manpower column and its position, or `null`
 * when the template has no Manpower element or the element has no such column.
 *
 * Exported for the unit tests.
 */
export const findDivisionDepartmentColumn = (
  sections: StoredSection[],
): TemplateColumn | null => {
  const element = findManpowerTableElement(sections);
  const columns = Array.isArray(element?.columns)
    ? (element.columns as StoredColumn[])
    : [];

  const index = columns.findIndex(
    (column) =>
      typeof column?.label === 'string' &&
      column.label.trim() === MANPOWER_DIVISION_DEPARTMENT_COLUMN_LABEL,
  );

  return index === -1 ? null : { column: columns[index], index };
};

/**
 * Insert the template's column into every section of a plan document that
 * carries a Manpower table without it, and report how many were changed. The
 * column is copied verbatim so the plan shares the template's uid; the insert
 * index is the template's, clamped in case the plan stores fewer columns.
 *
 * `sections` is mutated in place — the caller writes the whole map back.
 *
 * Exported for the unit tests.
 */
export const backfillPlanSections = (
  sections: Record<string, PlanSection>,
  { column, index }: TemplateColumn,
): number => {
  let fixed = 0;

  for (const section of Object.values(sections)) {
    const table = section?.manpowerTable;
    if (!table) continue;

    const columns = Array.isArray(table.columns)
      ? (table.columns as StoredColumn[])
      : [];
    if (hasDivisionDepartmentColumn(columns)) continue;

    const at = Math.min(index, columns.length);
    table.columns = [
      ...columns.slice(0, at),
      { uid: column.uid, label: column.label, mandatory: column.mandatory },
      ...columns.slice(at),
    ];
    fixed += 1;
  }

  return fixed;
};
