import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import { assignSectionIdentity } from '@modules/operation-plan/utils/section-uids.util';

/**
 * Backfills the section-object-level `uid` (UUID v4) and `order` on every
 * section of existing OperationPlan / OperationPlanCopy / OperationalPlanVersion
 * docs. Complements 20260429-section-uids (which stamped child structures, not
 * the section object itself).
 *
 * Idempotent and uid-stable: existing section `uid`s are never regenerated
 * (cross-section references such as an entity's `keyProcesses` -> Key Processes
 * row uid depend on this), and existing `order` values are preserved. `order`
 * is derived from the legacy numeric key suffix (`section3` -> 3).
 */
export const DCR_20260616_SECTION_IDENTITY_BACKFILL = {
  key: '20260616-SECTION-IDENTITY-BACKFILL',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260616-section-identity-backfill.ts');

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
            const { changed, fieldsUpdated } = assignSectionIdentity(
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
          `[20260616-SECTION-IDENTITY-BACKFILL] ${failures.length} doc(s) failed:`,
        );
        for (const f of failures) {
          logger.error('DCR', `  - ${f.type}#${f.id}: ${f.error}`);
        }
        throw new Error(
          `20260616-SECTION-IDENTITY-BACKFILL failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260616-SECTION-IDENTITY-BACKFILL completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260616-section-identity-backfill.ts',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
