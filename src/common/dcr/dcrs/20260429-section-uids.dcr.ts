import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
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
        { repo: operationPlanRepository, type: 'operationPlans' },
        { repo: operationPlanCopyRepository, type: 'operationPlanCopies' },
        { repo: operationPlanVersionRepository, type: 'operationPlanVersions' },
      ] as const;

      const failures: Array<{ id: string; type: string; error: string }> = [];

      for (const { repo, type } of collections) {
        const model = (repo as unknown as { model: Model<unknown> }).model;
        let processed = 0;
        let modified = 0;
        let totalFieldsUpdated = 0;

        const cursor = model.find().lean().cursor();
        for await (const doc of cursor) {
          processed += 1;
          const rawId = (doc as { _id: unknown })._id;
          const documentId =
            typeof rawId === 'string'
              ? rawId
              : (rawId as { toString(): string }).toString();

          try {
            const { changed, fieldsUpdated } = assignSectionUids(
              (doc as { sections?: unknown }).sections,
            );
            if (!changed) continue;

            await model.updateOne(
              { _id: rawId },
              {
                $set: {
                  sections: (doc as { sections?: unknown }).sections,
                },
              },
              { runValidators: false },
            );
            modified += 1;
            totalFieldsUpdated += fieldsUpdated;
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
          `[${type}] Processed: ${processed}, modified: ${modified}, fields updated: ${totalFieldsUpdated}`,
        );
      }

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260429-SECTION-UIDS] ${failures.length} doc(s) failed:`,
        );
        for (const f of failures) {
          logger.error('DCR', `  - ${f.type}#${f.id}: ${f.error}`);
        }
        throw new Error(
          `20260429-SECTION-UIDS failed for ${failures.length} document(s) — see log above`,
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
