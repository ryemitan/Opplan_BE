import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildDefaultWorkProgrammePillars } from '@modules/op-plan-template/utils/default-template-structure.util';
import { WorkProgramService } from '@modules/work-program/work-program.service';

/**
 * The templates the default-template migration seeded (20260720) — the only ones
 * this DCR touches. Everything else is admin-authored: an empty Work Programmes
 * element there is a draft the admin has not filled in yet, not a defect.
 */
const SEEDED_TEMPLATE_NAMES = [
  'Standard Template',
  'Template for 2024',
  'Template for 2025',
  'Template for 2026',
];

/** A stored template section/item, as loosely typed as the template document. */
type StoredItem = { type?: unknown; pillars?: unknown };
type StoredSection = { items?: unknown };

/**
 * AOP-7079 bugfix — give the migration-seeded templates their Work Programmes
 * pillars.
 *
 * Background: the default blueprint (`buildDefaultTemplateStructure`) placed a
 * Work Programmes element carrying only its label. That was deliberate at
 * AOP-6534 time — materialization dispatches "no pillars ⇒ legacy hardcoded
 * 12-programme block", so OP creation for 2024–2026 reproduced the pre-template
 * structure. But the template builder has nothing to render from an element with
 * no pillars: the Standard Template and the three year templates show "No pillars
 * and objectives have been added" plus the "At least one Pillar/Objective must be
 * added" publish error, so a Platform Administrator cannot fork a usable template
 * without hand-building all twelve pillars.
 *
 * The blueprint now seeds the pillars, but the seeding DCRs already ran on every
 * environment (the runner records their keys and never retries), so the live
 * templates need this backfill.
 *
 * Per template: the Work Programmes element is a template-wide singleton, so it
 * is located by type with no positional guessing, and pillars are only written
 * when it has none — an element an admin already configured is left alone, which
 * also makes a re-run a no-op. Section, item and label identities are untouched;
 * only `pillars` is added.
 *
 * Safe on the read side: the three year templates are Published and do drive OP
 * creation, but materialization keeps the legacy hardcoded block for years before
 * `FIRST_TEMPLATE_YEAR`, so the pillars added here change no OP document.
 */
export const DCR_20260819_BACKFILL_TEMPLATE_WORK_PROGRAMME_PILLARS = {
  key: '20260819-BACKFILL-TEMPLATE-WORK-PROGRAMME-PILLARS',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260819-BACKFILL-TEMPLATE-WORK-PROGRAMME-PILLARS',
      );

      const repo = app.get(OpPlanTemplateRepository);
      // Read live rather than from a literal list, so a work programme renamed
      // or added through Manage Work Programmes (AOP-6868) is reflected.
      const workProgrammeNames = (
        await app.get(WorkProgramService).findMany()
      ).map(({ name }) => name);

      if (workProgrammeNames.length === 0) {
        logger.error(
          'DCR',
          'No work programmes found — nothing to seed the pillars from.',
        );
        return;
      }

      for (const name of SEEDED_TEMPLATE_NAMES) {
        const template = await repo.findByName(name);
        if (!template) {
          logger.log('DCR', `${name} not found, skipping.`);
          continue;
        }

        const sections = (template.sections ??
          []) as unknown as StoredSection[];
        const element = findWorkProgrammesElement(sections);

        if (!element) {
          logger.log(
            'DCR',
            `${name} has no Work Programmes element, skipping.`,
          );
          continue;
        }

        if (Array.isArray(element.pillars) && element.pillars.length > 0) {
          logger.log('DCR', `${name} already carries pillars, skipping.`);
          continue;
        }

        element.pillars = buildDefaultWorkProgrammePillars(workProgrammeNames);

        await repo.updateById(template.id, {
          sections: sections as unknown as Record<string, unknown>[],
        });

        logger.log(
          'DCR',
          `Seeded ${workProgrammeNames.length} Work Programmes pillar(s) on ${name}.`,
        );
      }

      logger.log(
        'DCR',
        '20260819-BACKFILL-TEMPLATE-WORK-PROGRAMME-PILLARS completed.',
      );
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260819-BACKFILL-TEMPLATE-WORK-PROGRAMME-PILLARS',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/**
 * The template's Work Programmes element — a singleton across the whole template
 * (enforced at the service layer), so the first match is the only one. Returned
 * by reference: the caller mutates it in place and writes the whole `sections`
 * array back, preserving every other identity.
 *
 * Exported for the unit tests.
 */
export const findWorkProgrammesElement = (
  sections: StoredSection[],
): StoredItem | null => {
  for (const section of Array.isArray(sections) ? sections : []) {
    const items = Array.isArray(section?.items)
      ? (section.items as StoredItem[])
      : [];
    const element = items.find(
      (item) => item?.type === ETemplateItemType.WORK_PROGRAMMES,
    );
    if (element) {
      return element;
    }
  }

  return null;
};
