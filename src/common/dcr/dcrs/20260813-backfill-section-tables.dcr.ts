import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { SectionTable } from '@common/database/schemas/table.schema';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { buildTableFromColumns } from '@modules/operation-plan/utils/materialize-template.util';

/** A stored template item, as loosely typed as the template document itself. */
type StoredItem = {
  uid?: unknown;
  type?: unknown;
  order?: unknown;
  label?: unknown;
  required?: unknown;
  visibleForSubsidiary?: unknown;
  columns?: unknown;
};

type StoredTemplateSection = { uid?: unknown; items?: unknown };

/** A plan section, as `.lean()` hands it back. */
type PlanSection = {
  title?: unknown;
  templateSectionUid?: unknown;
  table?: {
    uid?: string;
    // `header` rides along on real documents; only `accessorKey` is read here.
    columns?: { accessorKey?: string; [key: string]: unknown }[];
    data?: unknown;
  };
  tables?: unknown;
};

const TABLE_ITEM_TYPES: ReadonlySet<string> = new Set<string>([
  ETemplateItemType.TABLE,
  ETemplateItemType.RISKS_MITIGANTS_TABLE,
]);

/**
 * AOP-6971 bugfix — restore the tables a plan lost when it was created.
 *
 * Background: materialization assigned every Table / Risks & Mitigants element
 * of a section into the single `Section.table` field, so whichever table came
 * last overwrote the rest. A plan created from a template whose section holds
 * two or more tables therefore reached the builder with exactly one of them, and
 * the others were never written to the document at all. The fix makes
 * materialization emit `tables[]`, but it is not retroactive: plans created
 * before it still carry the one surviving table.
 *
 * This DCR rebuilds `tables[]` on those plans from their own template:
 *
 *  - only sections whose template holds **two or more** table elements are
 *    touched — a single-table section never lost anything and reads correctly
 *    through the legacy field;
 *  - the surviving `Section.table` is matched to its template element by column
 *    accessor keys (its `uid` is a materialization-time UUID, not the element's,
 *    so it cannot be matched by identity). The matched entry keeps that table's
 *    `uid` and **rows**, so nothing the user typed is lost and comments anchored
 *    to those row uids keep resolving;
 *  - the remaining tables are added with one empty seeded row, exactly as
 *    materialization would have created them;
 *  - Subsidiary plans reuse materialization's visibility filter, so a plan only
 *    gets the elements it would have been created with.
 *
 * `Section.table` is deliberately **left untouched**. On an affected plan the
 * surviving data belongs to whichever table came last, so pointing `table` at
 * `tables[0]` would move the user's rows out of the field that legacy readers
 * resolve. Everything that matters prefers `tables[]` when it is non-empty (the
 * builder, the review validator), so the divergence is inert — the one exception
 * is create-OP-from-existing-plan, which reads the source's `table` and so still
 * carries that one table's data rather than the first one's.
 *
 * Runs over OperationPlan **and** OperationPlanCopy: publishing a copy
 * overwrites the main document's sections, so a copy left un-backfilled would
 * undo the fix on publish. OperationalPlanVersion snapshots are intentionally
 * skipped — they record what was actually published at the time, and a version
 * is read-only history rather than a document anyone edits.
 *
 * Idempotent: a section that already carries a non-empty `tables[]` is skipped,
 * so a re-run and a post-fix plan are both no-ops.
 */
export const DCR_20260813_BACKFILL_SECTION_TABLES = {
  key: '20260813-BACKFILL-SECTION-TABLES',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260813-BACKFILL-SECTION-TABLES');

      const templateRepository = app.get(OpPlanTemplateRepository);
      const collections = [
        { repo: app.get(OperationPlanRepository), type: 'operationPlans' },
        {
          repo: app.get(OperationPlanCopyRepository),
          type: 'operationPlanCopies',
        },
      ] as const;

      // One fetch per template, not per plan.
      const templateCache = new Map<string, StoredTemplateSection[] | null>();
      const loadTemplateSections = async (
        templateId: string,
      ): Promise<StoredTemplateSection[] | null> => {
        if (!templateCache.has(templateId)) {
          const template = await templateRepository.findById(templateId);
          templateCache.set(
            templateId,
            template
              ? ((template.sections ??
                  []) as unknown as StoredTemplateSection[])
              : null,
          );
        }
        return templateCache.get(templateId) ?? null;
      };

      const failures: Array<{ id: string; type: string; error: string }> = [];
      const unmatched: string[] = [];
      const missingTemplates = new Set<string>();

      for (const { repo, type } of collections) {
        const model = (repo as unknown as { model: Model<unknown> }).model;
        let processed = 0;
        let modified = 0;
        let sectionsFixed = 0;

        // Only template-driven plans can be affected; legacy plans
        // (`templateId: null`) never went through materialization.
        const cursor = model
          .find({ templateId: { $ne: null } })
          .lean()
          .cursor();

        for await (const doc of cursor) {
          processed += 1;
          const rawId = (doc as { _id: unknown })._id;
          const documentId = String(rawId);

          try {
            const templateId = String(
              (doc as { templateId?: unknown }).templateId,
            );
            const templateSections = await loadTemplateSections(templateId);
            if (!templateSections) {
              missingTemplates.add(templateId);
              continue;
            }

            const sections = (doc as { sections?: Record<string, PlanSection> })
              .sections;
            if (!sections) continue;

            const isSubsidiary =
              (doc as { entityType?: unknown }).entityType ===
              EOperationPlanEntityType.SUBSIDIARY;

            let changed = false;

            for (const [key, section] of Object.entries(sections)) {
              const templateSection = templateSections.find(
                (candidate) =>
                  String(candidate.uid) === String(section.templateSectionUid),
              );
              if (!templateSection) continue;

              const result = buildBackfilledSectionTables(
                section,
                templateSection,
                isSubsidiary,
              );
              if (!result) continue;

              sections[key] = { ...section, tables: result.tables };
              changed = true;
              sectionsFixed += 1;

              if (!result.matchedExistingTable) {
                unmatched.push(`${type}#${documentId}/${key}`);
              }
            }

            if (!changed) continue;

            await model.updateOne(
              { _id: rawId },
              { $set: { sections } },
              { runValidators: false },
            );
            modified += 1;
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
          `Template ${templateId} not found — plans referencing it were skipped.`,
        );
      }

      if (unmatched.length > 0) {
        // The surviving table matched no template element by columns: the
        // template's columns were edited after the plan was created, or the plan
        // predates the element. Its rows could not be placed, so every table in
        // that section was seeded empty — flagged for manual review.
        logger.error(
          'DCR',
          `${unmatched.length} section(s) had a table that matched no template ` +
            `element by columns; their rows were not carried over: ${unmatched.join(', ')}`,
        );
      }

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260813-BACKFILL-SECTION-TABLES] ${failures.length} doc(s) failed:`,
        );
        for (const failure of failures) {
          logger.error(
            'DCR',
            `  - ${failure.type}#${failure.id}: ${failure.error}`,
          );
        }
        throw new Error(
          `20260813-BACKFILL-SECTION-TABLES failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260813-BACKFILL-SECTION-TABLES completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260813-BACKFILL-SECTION-TABLES',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/** The template's table elements for one section, in the order the plan built them. */
const templateTableItems = (
  templateSection: StoredTemplateSection,
  isSubsidiary: boolean,
): StoredItem[] => {
  const items = Array.isArray(templateSection.items)
    ? (templateSection.items as StoredItem[])
    : [];

  return items
    .filter(
      (item) =>
        typeof item?.type === 'string' &&
        TABLE_ITEM_TYPES.has(item.type) &&
        (!isSubsidiary || item.visibleForSubsidiary === true),
    )
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
};

const accessorKeySignature = (columns?: { accessorKey?: string }[]): string =>
  (columns ?? []).map((column) => column?.accessorKey ?? '').join(' ');

const columnUidSignature = (columns: unknown): string =>
  (Array.isArray(columns) ? columns : [])
    .map((column) => String((column as { uid?: unknown })?.uid ?? ''))
    .join(' ');

/**
 * Rebuilds a section's `tables[]` from its template section, preserving the rows
 * of the one table that survived materialization. Returns null when there is
 * nothing to do: the section already carries tables, or its template never held
 * more than one, so no table was ever lost.
 *
 * Exported for unit tests — the branching here is the whole risk of the DCR.
 */
export const buildBackfilledSectionTables = (
  section: PlanSection,
  templateSection: StoredTemplateSection,
  isSubsidiary: boolean,
): { tables: SectionTable[]; matchedExistingTable: boolean } | null => {
  if (Array.isArray(section.tables) && section.tables.length > 0) {
    return null;
  }

  const items = templateTableItems(templateSection, isSubsidiary);
  if (items.length < 2) {
    return null;
  }

  const existingSignature = accessorKeySignature(section.table?.columns);
  const matchIndex = existingSignature
    ? items.findIndex(
        (item) => columnUidSignature(item.columns) === existingSignature,
      )
    : -1;

  const tables = items.map((item, index) => {
    const built = buildTableFromColumns(
      (Array.isArray(item.columns) ? item.columns : []) as {
        uid: string;
        label: string;
        tooltip?: string;
      }[],
    );
    const isSurvivor = index === matchIndex;
    const label = typeof item.label === 'string' ? item.label.trim() : '';

    return {
      // The survivor keeps the uid the plan already used, so anything anchored
      // to it stays valid; the rest take their template element's uid, exactly
      // as materialization now seeds them.
      uid: isSurvivor
        ? section.table?.uid ?? String(item.uid ?? '')
        : String(item.uid ?? ''),
      ...(label ? { label } : {}),
      required: item.required === true,
      kind:
        item.type === ETemplateItemType.RISKS_MITIGANTS_TABLE
          ? ('risksMitigants' as const)
          : ('table' as const),
      columns: built.columns,
      // Rows come from the surviving table where there is one; every other
      // table gets materialization's empty seed row.
      data:
        isSurvivor && Array.isArray(section.table?.data)
          ? (section.table.data as Record<string, unknown>[])
          : built.data,
    };
  });

  return { tables, matchedExistingTable: matchIndex >= 0 };
};
