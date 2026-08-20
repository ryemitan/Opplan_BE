import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildLegacyTemplateBudget } from '@modules/op-plan-template/utils/legacy-template-budget.util';

/**
 * The templates the default-template migration seeded (20260720) — the only ones
 * this DCR touches. An admin-authored template's Budget is the admin's own
 * arrangement, and the twelve-group default is the correct starting point there.
 */
const SEEDED_TEMPLATE_NAMES = [
  'Standard Template',
  'Template for 2024',
  'Template for 2025',
  'Template for 2026',
];

/** A stored template section/item, as loosely typed as the template document. */
type StoredItem = { type?: unknown; categories?: unknown };
type StoredSection = { items?: unknown };

/**
 * AOP-7081 bugfix — put the legacy budget structure back on the
 * migration-seeded templates.
 *
 * Background: the blueprint seeded the Budget element from
 * `buildDefaultTemplateBudget()` — AOP-1511 AC #5, the product's clean starting
 * structure: twelve Operating Expenditure groups and eight Capital Expenditure
 * fields. The AOP-6534 design recorded that as intentional ("the AOP-1511
 * exception"), but AC #5 is the default for a Budget element an admin *adds* to
 * a template. What governs the migrated years is that story's Migration section:
 * the legacy two-category budget becomes three, and "the fields within these
 * categories will remain unchanged". So the Standard Template and the three year
 * templates came out carrying a budget no 2024-2026 plan has — four legacy
 * Capital Expenditure fields replaced by eight, and four Operating Expenditure
 * groups by twelve.
 *
 * The blueprint now seeds `buildLegacyTemplateBudget()`, but the seeding DCRs
 * already ran on every environment (the runner records their keys and never
 * retries), so the live templates need this rewrite.
 *
 * Per template: the Budget element is a template-wide singleton, so it is
 * located by type with no positional guessing, and its `categories` are replaced
 * wholesale. Unlike the column backfills, there is nothing to preserve — the
 * seeded categories are the wrong structure end to end, and a template carries
 * no values, so fresh uids cost nothing. The element's own uid, label and
 * `required` flag are untouched, as is every other item in the section.
 *
 * Guarded by a structure check rather than a blanket rewrite: a template whose
 * Budget already matches the legacy category set is skipped, so a re-run is a
 * no-op and a template an admin has since reworked by hand is not clobbered.
 *
 * Plans are deliberately out of scope. A plan materialized from one of these
 * templates copied the wrong structure, but replacing its budget tree would
 * discard the amounts entered against it, and the twelve legacy-to-new group
 * pairings have no faithful mapping. Those plans are re-created rather than
 * migrated.
 */
export const DCR_20260820_RESTORE_TEMPLATE_LEGACY_BUDGET = {
  key: '20260820-RESTORE-TEMPLATE-LEGACY-BUDGET',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260820-RESTORE-TEMPLATE-LEGACY-BUDGET');

      const repo = app.get(OpPlanTemplateRepository);

      for (const name of SEEDED_TEMPLATE_NAMES) {
        const template = await repo.findByName(name);
        if (!template) {
          logger.log('DCR', `${name} not found, skipping.`);
          continue;
        }

        const sections = (template.sections ??
          []) as unknown as StoredSection[];
        const element = findBudgetElement(sections);

        if (!element) {
          logger.log('DCR', `${name} has no Budget element, skipping.`);
          continue;
        }

        if (hasLegacyBudgetStructure(element.categories)) {
          logger.log(
            'DCR',
            `${name} already carries the legacy budget structure, skipping.`,
          );
          continue;
        }

        element.categories = buildLegacyTemplateBudget();

        await repo.updateById(template.id, {
          sections: sections as unknown as Record<string, unknown>[],
        });

        logger.log('DCR', `Restored the legacy budget structure on ${name}.`);
      }

      logger.log('DCR', '20260820-RESTORE-TEMPLATE-LEGACY-BUDGET completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260820-RESTORE-TEMPLATE-LEGACY-BUDGET',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/**
 * The template's Budget element — a singleton across the whole template
 * (enforced at the service layer), so the first match is the only one. Returned
 * by reference: the caller mutates it in place and writes the whole `sections`
 * array back, preserving every other identity.
 *
 * Exported for the unit tests.
 */
export const findBudgetElement = (
  sections: StoredSection[],
): StoredItem | null => {
  for (const section of Array.isArray(sections) ? sections : []) {
    const items = Array.isArray(section?.items)
      ? (section.items as StoredItem[])
      : [];
    const element = items.find(
      (item) => item?.type === ETemplateItemType.BUDGET,
    );
    if (element) {
      return element;
    }
  }

  return null;
};

/**
 * Whether the stored categories are already the legacy set.
 *
 * The two structures carry the same three categories with the same kinds and
 * labels — they diverge only underneath, so the category level alone cannot tell
 * them apart. What distinguishes them is the shape one level down: legacy
 * Operating Expenditure has four groups against the default's twelve, and legacy
 * Capital Expenditure four fields against eight. Comparing each category's kind
 * plus its immediate field and group counts is therefore enough, and it stays
 * indifferent to the uids and labels the DCR is free to replace.
 *
 * A non-array `fields`/`groups` counts as -1 so a malformed category never
 * matches the expected 0.
 *
 * Exported for the unit tests.
 */
export const hasLegacyBudgetStructure = (categories: unknown): boolean => {
  if (!Array.isArray(categories)) {
    return false;
  }

  const legacy = buildLegacyTemplateBudget();
  if (categories.length !== legacy.length) {
    return false;
  }

  return legacy.every((expected, index) => {
    const stored = categories[index] as {
      kind?: unknown;
      fields?: unknown;
      groups?: unknown;
    };

    return (
      stored?.kind === expected.kind &&
      countFields(stored.fields) === expected.fields.length &&
      countGroups(stored.groups) === expected.groups.length
    );
  });
};

const countFields = (fields: unknown): number =>
  Array.isArray(fields) ? fields.length : -1;

const countGroups = (groups: unknown): number =>
  Array.isArray(groups) ? groups.length : -1;
