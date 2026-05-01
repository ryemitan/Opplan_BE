import { INestApplicationContext } from '@nestjs/common';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { assignSectionUids } from '@modules/operation-plan/utils/section-uids.util';

/**
 * Backfills `uid` (UUID v4) on every dynamic structure in `sections` for
 * existing OperationPlan / OperationPlanCopy / OperationalPlanVersion docs,
 * and renames any legacy `rowId` -> `uid` (preserving the original value so
 * comments anchored on row uids keep resolving). Idempotent.
 */
export const DCR_20260429_SECTION_UIDS = {
  key: '20260429-SECTION-UIDS',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260429-section-uids.ts');

      const operationPlanRepository = app.get(OperationPlanRepository);
      const operationPlanCopyRepository = app.get(OperationPlanCopyRepository);
      const operationPlanVersionRepository = app.get(
        OperationalPlanVersionRepository,
      );

      const collections = [
        {
          docs: await operationPlanRepository.findAll(),
          repo: operationPlanRepository,
          type: 'operationPlans',
        },
        {
          docs: await operationPlanCopyRepository.findAll(),
          repo: operationPlanCopyRepository,
          type: 'operationPlanCopies',
        },
        {
          docs: await operationPlanVersionRepository.findAll(),
          repo: operationPlanVersionRepository,
          type: 'operationPlanVersions',
        },
      ] as const;

      for (const { docs, repo, type } of collections) {
        let modifiedDocs = 0;
        let totalFieldsUpdated = 0;

        for (const doc of docs) {
          const documentId =
            typeof doc._id === 'string' ? doc._id : doc._id.toString();

          const { changed, fieldsUpdated } = assignSectionUids(
            (doc as { sections?: unknown }).sections,
          );

          if (changed) {
            await (
              repo as unknown as {
                update: (id: string, item: unknown) => Promise<unknown>;
              }
            ).update(documentId, doc);
            modifiedDocs += 1;
            totalFieldsUpdated += fieldsUpdated;
          }
        }

        logger.log(
          'DCR',
          `[${type}] Modified documents: ${modifiedDocs}, fields updated: ${totalFieldsUpdated}`,
        );
      }

      logger.log('DCR', '20260429-SECTION-UIDS completed.');
    } catch (error) {
      logger.error('DCR', 'Error while running DCR: 20260429-section-uids.ts');
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
