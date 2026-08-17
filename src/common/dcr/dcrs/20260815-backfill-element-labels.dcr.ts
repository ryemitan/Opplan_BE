import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { ManpowerTable } from '@common/database/schemas/manpower-table.schema';
import {
  EOperationPlanEntityType,
  ESectionContentType,
} from '@common/enums/operation-plan.enum';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';

/** A stored template item, as loosely typed as the template document itself. */
type StoredItem = {
  type?: unknown;
  order?: unknown;
  label?: unknown;
  visibleForSubsidiary?: unknown;
  columns?: unknown;
};

type StoredTemplateSection = { uid?: unknown; items?: unknown };

/**
 * The label-carrying half of a stored object — its own columns/rows/categories
 * ride along untouched and are only typed loosely.
 */
type Labelled = { label?: string; [key: string]: unknown };

/** A plan section, as `.lean()` hands it back. Exported for the unit tests. */
export type PlanSection = {
  templateSectionUid?: unknown;
  content?: Labelled[];
  keyProcessesTable?: Labelled;
  budgetData?: Labelled;
  manpower?: unknown;
  manpowerTable?: ManpowerTable;
};

/**
 * AOP-6968 bugfix — restore the element labels a plan never received.
 *
 * Background: materialization carried the admin-entered label for Table /
 * Risks & Mitigants elements (`tables[].label`) and for Work Programmes
 * (`section.subtitle`), but dropped it for Key Processes, Manpower, Budget and
 * Text Area — those plan fields had no slot for it. The OP builder therefore
 * fell back to a hardcoded generic name ("Key Processes", "Budget", …) for every
 * such element. The fix gives each of them a slot and fills it at
 * materialization, and additionally carries the Manpower **columns**, which were
 * dropped the same way and left the builder rendering a hardcoded column set.
 * None of that is retroactive: plans created before it carry no labels, so after
 * the fix they would render those elements with no heading at all.
 *
 * This DCR stamps the missing labels onto those plans from their own template:
 *
 *  - sections are paired with their template section by `templateSectionUid`;
 *  - Key Processes / Manpower / Budget are singletons within a section, so each
 *    is matched by element type — unambiguous, no positional guessing;
 *  - Manpower also gets its `manpowerTable.columns` from the template element,
 *    so the builder stops falling back to the predefined column set;
 *  - Text Area labels are positional (a section may hold several, and users add
 *    their own through "+ Add Field"), so a section is only backfilled when its
 *    template Text Area count matches the plan's — that means nothing was added
 *    or removed and the Nth entry is certainly the Nth element. Sections that
 *    fail that check are logged and left alone rather than mislabelled;
 *  - Subsidiary plans reuse materialization's visibility filter, so a plan is
 *    only given the elements it would have been created with.
 *
 * A label the admin left blank is not written: the builder then renders no
 * heading, which is the fixed behaviour.
 *
 * Runs over OperationPlan **and** OperationPlanCopy: publishing a copy
 * overwrites the main document's sections, so a copy left un-backfilled would
 * undo the fix on publish. OperationalPlanVersion snapshots are intentionally
 * skipped — a version records what was published at the time and is read-only
 * history.
 *
 * Idempotent: a field that already carries a label is never overwritten, so a
 * re-run and a post-fix plan are both no-ops.
 */
export const DCR_20260815_BACKFILL_ELEMENT_LABELS = {
  key: '20260815-BACKFILL-ELEMENT-LABELS',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260815-BACKFILL-ELEMENT-LABELS');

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
      const skippedTextAreas: string[] = [];
      const missingTemplates = new Set<string>();

      for (const { repo, type } of collections) {
        const model = (repo as unknown as { model: Model<unknown> }).model;
        let processed = 0;
        let modified = 0;
        let sectionsFixed = 0;

        // Only template-driven plans can be affected; legacy plans
        // (`templateId: null`) never went through materialization, and their
        // generic element names are the correct headings.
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

              const result = backfillSectionLabels(
                section,
                templateSection,
                isSubsidiary,
              );
              if (!result.changed) continue;

              sections[key] = section;
              changed = true;
              sectionsFixed += 1;

              if (result.textAreasSkipped) {
                skippedTextAreas.push(`${type}#${documentId}/${key}`);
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

      if (skippedTextAreas.length > 0) {
        // The section's Text Area count no longer matches its template's, so no
        // entry could be mapped to an element with certainty. Those Text Areas
        // keep no heading; the named elements in the same section were still
        // backfilled.
        logger.log(
          'DCR',
          `${skippedTextAreas.length} section(s) had a Text Area count that ` +
            `diverged from their template; their Text Area labels were left ` +
            `unset: ${skippedTextAreas.join(', ')}`,
        );
      }

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260815-BACKFILL-ELEMENT-LABELS] ${failures.length} doc(s) failed:`,
        );
        for (const failure of failures) {
          logger.error(
            'DCR',
            `  - ${failure.type}#${failure.id}: ${failure.error}`,
          );
        }
        throw new Error(
          `20260815-BACKFILL-ELEMENT-LABELS failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260815-BACKFILL-ELEMENT-LABELS completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260815-BACKFILL-ELEMENT-LABELS',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/** The template items of one section that the plan was created with, in order. */
const visibleItems = (
  templateSection: StoredTemplateSection,
  isSubsidiary: boolean,
): StoredItem[] => {
  const items = Array.isArray(templateSection.items)
    ? (templateSection.items as StoredItem[])
    : [];

  return items
    .filter((item) => !isSubsidiary || item.visibleForSubsidiary === true)
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
};

const trimmedLabel = (item: StoredItem | undefined): string =>
  typeof item?.label === 'string' ? item.label.trim() : '';

const manpowerColumns = (item: StoredItem): ManpowerTable['columns'] =>
  (Array.isArray(item.columns) ? item.columns : []).map((column) => {
    const stored = column as {
      uid?: unknown;
      label?: unknown;
      mandatory?: unknown;
    };
    return {
      uid: String(stored.uid ?? ''),
      label: String(stored.label ?? ''),
      mandatory: stored.mandatory === true,
    };
  });

/**
 * A section's Text Area content entries, in order. A DESCRIPTION entry that a
 * Subsection owns is excluded: the builder pairs a Subsection with the following
 * DESCRIPTION whose uid is the subsection's plus `-description`, and that one is
 * the subsection's body, not a Text Area element.
 */
const textAreaEntries = (
  section: PlanSection,
): NonNullable<PlanSection['content']> => {
  const content = section.content ?? [];

  return content.filter((entry, index) => {
    if (entry?.type !== ESectionContentType.DESCRIPTION) return false;

    const previous = content[index - 1];
    const ownedBySubsection =
      previous?.type === ESectionContentType.SUBSECTION &&
      String(entry.uid ?? '') === `${String(previous.uid ?? '')}-description`;

    return !ownedBySubsection;
  });
};

/**
 * Stamps the labels a section is missing, in place. Returns whether anything
 * changed and whether the Text Area pass had to be skipped as unmappable.
 *
 * Exported for unit tests — the matching rules here are the whole risk of the
 * DCR.
 */
export const backfillSectionLabels = (
  section: PlanSection,
  templateSection: StoredTemplateSection,
  isSubsidiary: boolean,
): { changed: boolean; textAreasSkipped: boolean } => {
  const items = visibleItems(templateSection, isSubsidiary);
  const byType = (type: ETemplateItemType) =>
    items.find((item) => item.type === type);

  let changed = false;

  const keyProcessesLabel = trimmedLabel(
    byType(ETemplateItemType.KEY_PROCESSES),
  );
  if (
    section.keyProcessesTable &&
    !section.keyProcessesTable.label &&
    keyProcessesLabel
  ) {
    section.keyProcessesTable.label = keyProcessesLabel;
    changed = true;
  }

  const budgetLabel = trimmedLabel(byType(ETemplateItemType.BUDGET));
  if (section.budgetData && !section.budgetData.label && budgetLabel) {
    section.budgetData.label = budgetLabel;
    changed = true;
  }

  // `manpower` is an array on every plan that has the element (materialization
  // seeds it empty), so its presence is what says the element is there.
  const manpowerItem = byType(ETemplateItemType.MANPOWER_TABLE);
  if (
    Array.isArray(section.manpower) &&
    manpowerItem &&
    !section.manpowerTable
  ) {
    const label = trimmedLabel(manpowerItem);
    section.manpowerTable = {
      ...(label ? { label } : {}),
      columns: manpowerColumns(manpowerItem),
    };
    changed = true;
  }

  const templateTextAreas = items.filter(
    (item) => item.type === ETemplateItemType.TEXT_AREA,
  );
  const planTextAreas = textAreaEntries(section);
  const textAreasSkipped =
    templateTextAreas.length > 0 &&
    templateTextAreas.length !== planTextAreas.length;

  if (!textAreasSkipped) {
    templateTextAreas.forEach((item, index) => {
      const entry = planTextAreas[index];
      const label = trimmedLabel(item);
      if (!entry || entry.label || !label) return;

      entry.label = label;
      changed = true;
    });
  }

  return { changed, textAreasSkipped };
};
