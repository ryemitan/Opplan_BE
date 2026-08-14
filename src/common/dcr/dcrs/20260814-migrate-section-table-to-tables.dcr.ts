import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { SectionTable } from '@common/database/schemas/table.schema';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { LEGACY_STRUCTURE_REFERENCE } from '@modules/operation-plan/utils/source-structure-reference.util';

type StoredItem = {
  uid?: unknown;
  type?: unknown;
  label?: unknown;
  required?: unknown;
  columns?: unknown;
};

type StoredTemplateSection = { uid?: unknown; items?: unknown };

type PlanSection = {
  templateSectionUid?: unknown;
  requiredParts?: unknown;
  table?: {
    uid?: string;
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
 * AOP-6971 follow-up — re-express every surviving single `table` as a
 * `tables[]` entry, so no reader needs the legacy field any more.
 *
 * Where {@link DCR_20260813_BACKFILL_SECTION_TABLES} *recovers* tables that
 * materialization destroyed (multi-table sections, rebuilt from the template),
 * this one carries the table that DID survive into the array. It covers
 * everything the first DCR deliberately left alone:
 *
 *  - template-era plans whose section holds a single table — nothing was lost
 *    there, so they were never backfilled and still carry only `table`;
 *  - legacy plans (`templateId: null`) — no template to rebuild from, their
 *    Risks & Mitigants table lives in `section8.table`;
 *  - version snapshots, which record what was published back when `table` was
 *    the only shape.
 *
 * The entry is the same table, re-expressed: `uid`, `columns` and `data` are
 * carried verbatim, so nothing renders differently and every comment anchored
 * to a row keeps resolving. Only the metadata the old shape could not express is
 * derived — `kind`, `label` and `required`, resolved in that order of trust:
 *
 *  1. the plan's own template element, matched by column accessor keys (the
 *     table's `uid` is a materialization-time UUID, not the element's);
 *  2. {@link LEGACY_STRUCTURE_REFERENCE} for a legacy-keyed section — the
 *     frozen record of the hardcoded structure, where `section8` is the Risks
 *     table;
 *  3. the section's own `requiredParts`, the only hint left otherwise.
 *
 * **`table` is left in place.** This DCR only adds; dropping the field is a
 * separate step, taken once this release has run everywhere and the read
 * fallbacks come out — otherwise a rollback would leave documents whose table
 * the previous build cannot find.
 *
 * Idempotent: a section that already carries a non-empty `tables[]` is skipped.
 */
export const DCR_20260814_MIGRATE_SECTION_TABLE_TO_TABLES = {
  key: '20260814-MIGRATE-SECTION-TABLE-TO-TABLES',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260814-MIGRATE-SECTION-TABLE-TO-TABLES',
      );

      const templateRepository = app.get(OpPlanTemplateRepository);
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
      let totalMigrated = 0;

      for (const { repo, type } of collections) {
        const model = (repo as unknown as { model: Model<unknown> }).model;
        let processed = 0;
        let modified = 0;
        let sectionsMigrated = 0;

        const cursor = model.find().lean().cursor();

        for await (const doc of cursor) {
          processed += 1;
          const rawId = (doc as { _id: unknown })._id;

          try {
            const sections = (doc as { sections?: Record<string, PlanSection> })
              .sections;
            if (!sections) continue;

            const rawTemplateId = (doc as { templateId?: unknown }).templateId;
            const templateSections = rawTemplateId
              ? await loadTemplateSections(String(rawTemplateId))
              : null;

            let changed = false;

            for (const [key, section] of Object.entries(sections)) {
              const templateSection =
                templateSections?.find(
                  (candidate) =>
                    String(candidate.uid) ===
                    String(section.templateSectionUid),
                ) ?? null;

              const entry = buildTableEntry(section, key, templateSection);
              if (!entry) continue;

              sections[key] = { ...section, tables: [entry] };
              changed = true;
              sectionsMigrated += 1;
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
              id: String(rawId),
              type,
              error: (error as Error).message,
            });
          }
        }

        totalMigrated += sectionsMigrated;
        logger.log(
          'DCR',
          `[${type}] Processed: ${processed}, modified: ${modified}, sections migrated: ${sectionsMigrated}`,
        );
      }

      logger.log(
        'DCR',
        `Re-expressed ${totalMigrated} single table(s) as tables[]. ` +
          'The legacy `table` field is intentionally left in place — remove it ' +
          'in a later release, once the read fallbacks are gone.',
      );

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260814-MIGRATE-SECTION-TABLE-TO-TABLES] ${failures.length} doc(s) failed:`,
        );
        for (const failure of failures) {
          logger.error(
            'DCR',
            `  - ${failure.type}#${failure.id}: ${failure.error}`,
          );
        }
        throw new Error(
          `20260814-MIGRATE-SECTION-TABLE-TO-TABLES failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260814-MIGRATE-SECTION-TABLE-TO-TABLES completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260814-MIGRATE-SECTION-TABLE-TO-TABLES',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

const accessorKeySignature = (columns?: { accessorKey?: string }[]): string =>
  (columns ?? []).map((column) => column?.accessorKey ?? '').join(' ');

const columnUidSignature = (columns: unknown): string =>
  (Array.isArray(columns) ? columns : [])
    .map((column) => String((column as { uid?: unknown })?.uid ?? ''))
    .join(' ');

/** The template element this section's surviving table was built from, if any. */
const matchTemplateItem = (
  section: PlanSection,
  templateSection: StoredTemplateSection | null,
): StoredItem | null => {
  if (!templateSection) return null;

  const signature = accessorKeySignature(section.table?.columns);
  if (!signature) return null;

  const items = Array.isArray(templateSection.items)
    ? (templateSection.items as StoredItem[])
    : [];

  return (
    items.find(
      (item) =>
        typeof item?.type === 'string' &&
        TABLE_ITEM_TYPES.has(item.type) &&
        columnUidSignature(item.columns) === signature,
    ) ?? null
  );
};

/**
 * Re-expresses a section's legacy single `table` as a `tables[]` entry, or null
 * when there is nothing to do — the section already carries the array, or never
 * had a table.
 *
 * Exported for unit tests: resolving `kind`/`required` across three generations
 * of document is the whole risk of this migration.
 */
export const buildTableEntry = (
  section: PlanSection,
  sectionKey: string,
  templateSection: StoredTemplateSection | null,
): SectionTable | null => {
  if (Array.isArray(section.tables) && section.tables.length > 0) {
    return null;
  }
  if (!section.table) {
    return null;
  }

  const requiredParts = Array.isArray(section.requiredParts)
    ? (section.requiredParts as string[])
    : [];

  const item = matchTemplateItem(section, templateSection);
  const legacyKind = LEGACY_STRUCTURE_REFERENCE.get(sectionKey)?.tableKind;

  const isRisks =
    item?.type === ETemplateItemType.RISKS_MITIGANTS_TABLE ||
    (!item && legacyKind === 'risksMitigants') ||
    (!item &&
      !legacyKind &&
      requiredParts.includes(ETemplateItemType.RISKS_MITIGANTS_TABLE));

  const label = typeof item?.label === 'string' ? item.label.trim() : '';

  return {
    // Carried verbatim: the table renders exactly as before and comments
    // anchored to its rows keep resolving.
    uid: section.table.uid,
    ...(label ? { label } : {}),
    required: item
      ? item.required === true
      : // A legacy Risks table is mandatory under the positional rules
        // (`validateSection7`); anything else falls back to `requiredParts`.
        legacyKind === 'risksMitigants' ||
        requiredParts.includes(ETemplateItemType.TABLE) ||
        requiredParts.includes(ETemplateItemType.RISKS_MITIGANTS_TABLE),
    kind: isRisks ? 'risksMitigants' : 'table',
    columns: (section.table.columns ??
      []) as unknown as SectionTable['columns'],
    data: (Array.isArray(section.table.data)
      ? section.table.data
      : []) as Record<string, unknown>[],
  };
};
