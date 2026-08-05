import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';

const STANDARD_TEMPLATE_NAME = 'Standard Template';
// The legacy (hardcoded-structure) years seeded as Published by the 20260720 DCR.
const PUBLISHED_TEMPLATE_YEARS = [2024, 2025, 2026];

/**
 * AOP-6678 bugfix — mark the migration-seeded default templates and restore the
 * legacy year templates that were wrongly unpublished.
 *
 * Background: the 20260720 DCR seeded `Standard Template` (Unpublished) and
 * `Template for 2024/2025/2026` (Published), but backfilled existing plans with
 * `legacyOpPlan` rather than `templateId`. The Unpublish freeze counts only
 * plans that carry a `templateId`, so it did not see the ~legacy plans that
 * exist for those years — letting BA unpublish the year templates. The publish
 * API refuses past years (`year >= FIRST_TEMPLATE_YEAR = 2027`), so they cannot
 * be re-published through the UI/API; this DCR restores them directly.
 *
 * Two parts (both idempotent):
 *  1. Stamp `isDefault = true` on the seeded default templates. This is the flag
 *     the widened Unpublish freeze keys on, so the restored year templates stay
 *     frozen while legacy plans exist for their year.
 *  2. Re-publish any of the legacy year templates that is currently not
 *     Published — restoring `status = Published` + its `year` — provided no other
 *     template already claims that year.
 */
export const DCR_20260805_RESTORE_DEFAULT_TEMPLATE_FLAGS = {
  key: '20260805-RESTORE-DEFAULT-TEMPLATE-FLAGS',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260805-RESTORE-DEFAULT-TEMPLATE-FLAGS');

      const repo = app.get(OpPlanTemplateRepository);

      await stampDefaultFlag(repo, logger);
      await restoreYearTemplates(repo, logger);

      logger.log('DCR', '20260805-RESTORE-DEFAULT-TEMPLATE-FLAGS completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260805-RESTORE-DEFAULT-TEMPLATE-FLAGS',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/** Part 1 — stamp `isDefault` on the seeded default templates (idempotent). */
async function stampDefaultFlag(
  repo: OpPlanTemplateRepository,
  logger: AppLogger,
): Promise<void> {
  const names = [
    STANDARD_TEMPLATE_NAME,
    ...PUBLISHED_TEMPLATE_YEARS.map((year) => `Template for ${year}`),
  ];

  for (const name of names) {
    const template = await repo.findByName(name);
    if (!template) {
      logger.log('DCR', `${name} not found, skipping isDefault stamp.`);
      continue;
    }
    if (template.isDefault === true) {
      logger.log('DCR', `${name} already flagged isDefault, skipping.`);
      continue;
    }
    await repo.updateById(template.id, { isDefault: true });
    logger.log('DCR', `Stamped isDefault on ${name}.`);
  }
}

/**
 * Part 2 — re-publish the legacy year templates that were unpublished. Only
 * touches a template that is currently not Published, and only when its year is
 * not already claimed by another Published template.
 */
async function restoreYearTemplates(
  repo: OpPlanTemplateRepository,
  logger: AppLogger,
): Promise<void> {
  for (const year of PUBLISHED_TEMPLATE_YEARS) {
    const name = `Template for ${year}`;
    const template = await repo.findByName(name);
    if (!template) {
      logger.log('DCR', `${name} not found, skipping restore.`);
      continue;
    }
    if (
      template.status === EOpPlanTemplateStatus.PUBLISHED &&
      template.year === year
    ) {
      logger.log('DCR', `${name} already Published for ${year}, skipping.`);
      continue;
    }

    const yearTaken = await repo.existsPublishedByYear(year, template.id);
    if (yearTaken) {
      logger.log(
        'DCR',
        `Cannot restore ${name}: year ${year} already claimed by another Published template.`,
      );
      continue;
    }

    await repo.updateById(template.id, {
      status: EOpPlanTemplateStatus.PUBLISHED,
      year,
    });
    logger.log('DCR', `Restored ${name} to Published for ${year}.`);
  }
}
