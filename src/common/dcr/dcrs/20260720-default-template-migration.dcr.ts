import { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { OpPlanTemplateRepository } from '@modules/op-plan-template/repositories/op-plan-template.repository';
import { buildDefaultTemplateStructure } from '@modules/op-plan-template/utils/default-template-structure.util';
import { WorkProgramService } from '@modules/work-program/work-program.service';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { OperationPlanCopy } from '@common/database/schemas/operation-plan-copy.schema';
import { OperationalPlanVersion } from '@common/database/schemas/operation-plan-version.schema';

const STANDARD_TEMPLATE_NAME = 'Standard Template';
// The legacy (hardcoded-structure) years, i.e. every year before
// FIRST_TEMPLATE_YEAR (2027) — see op-plan-template.constants.ts.
const PUBLISHED_TEMPLATE_YEARS = [2024, 2025, 2026];

/**
 * AOP-6534 — default template migration. Two parts:
 *
 *  1. Seeds the default OP-plan template catalog: backfills the Standard
 *     Template (created empty/Unpublished by the 20260615 DCR) with the
 *     canonical default structure (or creates it if absent), and creates a
 *     Published template per legacy year (2024/2025/2026) so OP creation for
 *     those years materializes the pre-template hardcoded structure (AOP-6612).
 *
 *  2. Backfills the `legacyOpPlan` flag on existing OP documents (main + edit
 *     copies + version snapshots), derived as `templateId == null` — so
 *     validation can pick the old vs new rule set from an explicit flag rather
 *     than sniffing `templateId`.
 *
 * Idempotent: templates are only (re)written when missing/empty, and the
 * `legacyOpPlan` backfill only touches documents where the flag is not yet set.
 */
export const DCR_20260720_DEFAULT_TEMPLATE_MIGRATION = {
  key: '20260720-DEFAULT-TEMPLATE-MIGRATION',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260720-DEFAULT-TEMPLATE-MIGRATION');

      await seedDefaultTemplates(app, logger);
      await backfillLegacyOpPlanFlag(app, logger);

      logger.log('DCR', '20260720-DEFAULT-TEMPLATE-MIGRATION completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260720-DEFAULT-TEMPLATE-MIGRATION',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};

/** Part 1 — seed the Standard Template + the Published year templates. */
async function seedDefaultTemplates(
  app: INestApplicationContext,
  logger: AppLogger,
): Promise<void> {
  const opPlanTemplateRepository = app.get(OpPlanTemplateRepository);
  // The Work Programmes element's pillars are seeded from the organizational
  // work programmes (AOP-7079) — read live so a name changed through Manage
  // Work Programmes is carried into the blueprint.
  const workProgrammeNames = (await app.get(WorkProgramService).findMany()).map(
    ({ name }) => name,
  );
  if (workProgrammeNames.length === 0) {
    logger.error(
      'DCR',
      'No work programmes found — the seeded templates would carry a Work ' +
        'Programmes element with no pillars.',
    );
  }

  // --- Standard Template (Unpublished, no year) ---
  const standardTemplate = await opPlanTemplateRepository.findByName(
    STANDARD_TEMPLATE_NAME,
  );

  if (!standardTemplate) {
    const structure = buildDefaultTemplateStructure(workProgrammeNames);
    await opPlanTemplateRepository.create({
      name: STANDARD_TEMPLATE_NAME,
      status: EOpPlanTemplateStatus.UNPUBLISHED,
      year: null,
      createdByUser: null,
      opPlanTitleFormat: structure.opPlanTitleFormat,
      sections: structure.sections as unknown as Record<string, unknown>[],
    });
    logger.log('DCR', 'Created Standard Template with the default structure.');
  } else if (
    !standardTemplate.sections ||
    standardTemplate.sections.length === 0
  ) {
    const structure = buildDefaultTemplateStructure(workProgrammeNames);
    await opPlanTemplateRepository.updateById(standardTemplate.id, {
      opPlanTitleFormat: structure.opPlanTitleFormat,
      sections: structure.sections as unknown as Record<string, unknown>[],
    });
    logger.log('DCR', 'Backfilled the Standard Template default structure.');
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

    const structure = buildDefaultTemplateStructure(workProgrammeNames);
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
}

/**
 * Part 2 — set `legacyOpPlan` on existing OP documents, derived per-document as
 * `templateId == null` (legacy) vs a set templateId (template-based). Runs on
 * the main plans, the edit copies and the version snapshots — the three
 * collections that carry `templateId`. Only touches documents where the flag is
 * absent, so re-runs are no-ops.
 */
async function backfillLegacyOpPlanFlag(
  app: INestApplicationContext,
  logger: AppLogger,
): Promise<void> {
  // Mongoose's `Model<T>` generic is invariant, so a concrete `Model<OperationPlan>`
  // does not assign to `Model<unknown>`; the double-cast mirrors 20260708.
  const collections: { label: string; model: Model<unknown> }[] = [
    {
      label: 'operation_plan',
      model: app.get(
        getModelToken(OperationPlan.name),
      ) as unknown as Model<unknown>,
    },
    {
      label: 'operation_plan_copy',
      model: app.get(
        getModelToken(OperationPlanCopy.name),
      ) as unknown as Model<unknown>,
    },
    {
      label: 'operationplanversion',
      model: app.get(
        getModelToken(OperationalPlanVersion.name),
      ) as unknown as Model<unknown>,
    },
  ];

  for (const { label, model } of collections) {
    // `{ templateId: null }` also matches documents predating the templateId
    // field (field absent) — correctly treated as legacy.
    const legacy = await model.updateMany(
      { legacyOpPlan: { $exists: false }, templateId: null },
      { $set: { legacyOpPlan: true } },
    );
    const templated = await model.updateMany(
      { legacyOpPlan: { $exists: false }, templateId: { $ne: null } },
      { $set: { legacyOpPlan: false } },
    );
    logger.log(
      'DCR',
      `[${label}] legacyOpPlan backfill — legacy: ${legacy.modifiedCount}, template-based: ${templated.modifiedCount}`,
    );
  }
}
