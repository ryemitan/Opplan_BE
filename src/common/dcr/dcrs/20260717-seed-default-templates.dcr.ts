import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildDefaultTemplateStructure } from '@modules/op-plan-template/utils/default-template-structure.util';

const STANDARD_TEMPLATE_NAME = 'Standard Template';
// The legacy (hardcoded-structure) years, i.e. every year before
// FIRST_TEMPLATE_YEAR (2027) — see op-plan-template.constants.ts.
const PUBLISHED_TEMPLATE_YEARS = [2024, 2025, 2026];

/**
 * AOP-6534 — seeds the default OP-plan template catalog on deploy:
 *  - backfills the Standard Template (created empty/Unpublished by the
 *    20260615 DCR) with the canonical default structure, or creates it if
 *    absent;
 *  - creates a Published template per legacy year (2024/2025/2026) so OP
 *    creation for those years materializes the pre-template hardcoded
 *    structure (see AOP-6612).
 *
 * Idempotent: the Standard Template is only backfilled while its `sections` are
 * empty, and a year template is only created when none already claims that year
 * (or name) — so re-running the DCR is a no-op.
 */
export const DCR_20260717_SEED_DEFAULT_TEMPLATES = {
  key: '20260717-SEED-DEFAULT-TEMPLATES',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260717-SEED-DEFAULT-TEMPLATES');

      const opPlanTemplateRepository = app.get(OpPlanTemplateRepository);

      // --- Standard Template (Unpublished, no year) ---
      const standardTemplate = await opPlanTemplateRepository.findByName(
        STANDARD_TEMPLATE_NAME,
      );

      if (!standardTemplate) {
        const structure = buildDefaultTemplateStructure();
        await opPlanTemplateRepository.create({
          name: STANDARD_TEMPLATE_NAME,
          status: EOpPlanTemplateStatus.UNPUBLISHED,
          year: null,
          createdByUser: null,
          opPlanTitleFormat: structure.opPlanTitleFormat,
          sections: structure.sections as unknown as Record<string, unknown>[],
        });
        logger.log(
          'DCR',
          'Created Standard Template with the default structure.',
        );
      } else if (
        !standardTemplate.sections ||
        standardTemplate.sections.length === 0
      ) {
        const structure = buildDefaultTemplateStructure();
        await opPlanTemplateRepository.updateById(standardTemplate.id, {
          opPlanTitleFormat: structure.opPlanTitleFormat,
          sections: structure.sections as unknown as Record<string, unknown>[],
        });
        logger.log(
          'DCR',
          'Backfilled the Standard Template default structure.',
        );
      } else {
        logger.log('DCR', 'Standard Template already populated, skipping.');
      }

      // --- Published year templates (2024/2025/2026) ---
      for (const year of PUBLISHED_TEMPLATE_YEARS) {
        const name = `Template for ${year}`;

        const alreadyExists =
          (await opPlanTemplateRepository.existsPublishedByYear(year)) ||
          (await opPlanTemplateRepository.existsByName(name));
        if (alreadyExists) {
          logger.log('DCR', `${name} already exists, skipping.`);
          continue;
        }

        const structure = buildDefaultTemplateStructure();
        await opPlanTemplateRepository.create({
          name,
          status: EOpPlanTemplateStatus.PUBLISHED,
          year,
          createdByUser: null,
          opPlanTitleFormat: structure.opPlanTitleFormat,
          sections: structure.sections as unknown as Record<string, unknown>[],
        });
        logger.log('DCR', `Created published ${name}.`);
      }

      logger.log('DCR', '20260717-SEED-DEFAULT-TEMPLATES completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260717-SEED-DEFAULT-TEMPLATES',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
