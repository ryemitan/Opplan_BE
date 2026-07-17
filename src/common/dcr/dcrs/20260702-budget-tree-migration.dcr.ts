import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';
import {
  isLegacyBudgetData,
  migrateLegacyBudgetData,
} from '@modules/operation-plan/utils/default-budget-tree.util';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reshapes the legacy fixed budget (`budgetData: { revenue{…}, expenditure{…} }`)
 * into the generalized tree (`{ uid, categories[] }`) on whichever section holds
 * it — resolved by presence, not a fixed key. Covers OperationPlan /
 * OperationPlanCopy / OperationalPlanVersion.
 *
 * - **Value-preserving:** every legacy leaf is read by its `legacyPath` and
 *   placed on the matching tree field (see `default-budget-tree.util.ts`), so
 *   `total_expenses` (Σ Operating + Capital) is byte-identical before/after.
 * - **Idempotent:** plans already in the tree shape (`categories` present) or
 *   with no budget section are skipped — safe to re-run.
 * - DocumentDB-safe: `find` + `updateOne` with a plain `$set` (no aggregation
 *   pipeline updates).
 */
export const DCR_20260702_BUDGET_TREE_MIGRATION = {
  key: '20260702-BUDGET-TREE-MIGRATION',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260702-budget-tree-migration.ts');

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
        let migrated = 0;

        const cursor = model.find().lean().cursor();
        for await (const doc of cursor) {
          processed += 1;
          const rawId = (doc as { _id: unknown })._id;
          const documentId =
            typeof rawId === 'string'
              ? rawId
              : (rawId as { toString(): string }).toString();

          try {
            const sections = (doc as { sections?: unknown }).sections;
            if (!isRecord(sections)) continue;

            let changed = false;
            for (const key of Object.keys(sections)) {
              const section = sections[key];
              if (isRecord(section) && isLegacyBudgetData(section.budgetData)) {
                section.budgetData = migrateLegacyBudgetData(
                  section.budgetData,
                );
                changed = true;
              }
            }
            if (!changed) continue;

            await model.updateOne(
              { _id: rawId },
              { $set: { sections } },
              { runValidators: false },
            );
            migrated += 1;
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
          `[${type}] Processed: ${processed}, migrated: ${migrated}`,
        );
      }

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260702-BUDGET-TREE-MIGRATION] ${failures.length} doc(s) failed:`,
        );
        for (const f of failures) {
          logger.error('DCR', `  - ${f.type}#${f.id}: ${f.error}`);
        }
        throw new Error(
          `20260702-BUDGET-TREE-MIGRATION failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260702-BUDGET-TREE-MIGRATION completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260702-budget-tree-migration.ts',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
