import { INestApplicationContext } from '@nestjs/common';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationalPlanVersionRepository } from '@modules/operational-plan-version/operational-plan-version.repository';

// Frozen literals — intentionally NOT the `EBudgetCategoryKind` enum, so this
// DCR keeps compiling (and behaving identically) after `OPERATING_EXPENDITURE`
// is removed from the enum in the same release.
const LEGACY_OPERATING_KIND = 'operating_expenditure';
const EXPENDITURE_KIND = 'expenditure';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reconciles budget trees left in the intermediate shape by the earlier
 * migration DCR (`20260702-budget-tree-migration`) to the final "Add Budget
 * Element" model:
 *  - relabels the legacy `operating_expenditure` category kind → `expenditure`,
 *  - stamps a contiguous 0-based `order` on any category that lacks one.
 *
 * Why a second DCR? `20260702` delegates to `migrateLegacyBudgetData`, which now
 * (as of the budget-element rework) already emits `expenditure` + category
 * `order`. Environments where `20260702` has NOT run yet (test/stage/prod) get
 * the correct shape on first run, so this DCR is a no-op there. Environments
 * where it already ran with the previous util (local/dev) are stuck in the
 * intermediate shape and marked done — they can only be fixed by this follow-up.
 *
 * - **Idempotent:** only touches categories that still carry the legacy kind or
 *   have no numeric `order`; a tree already in the final shape is skipped.
 *   Order is filled by array position and never overwrites an existing number.
 * - **Value-preserving:** only `kind`/`order` change — field values are untouched,
 *   so `total_expenses` stays byte-identical.
 * - DocumentDB-safe: `find` + `updateOne` with a plain `$set` (no aggregation
 *   pipeline updates). Covers OperationPlan / OperationPlanCopy /
 *   OperationalPlanVersion.
 */
export const DCR_20260708_BUDGET_KIND_RELABEL = {
  key: '20260708-BUDGET-KIND-RELABEL',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log('DCR', 'Running DCR: 20260708-budget-kind-relabel.ts');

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
        let updated = 0;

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
              if (!isRecord(section)) continue;
              const budgetData = section.budgetData;
              if (!isRecord(budgetData)) continue;
              const categories = budgetData.categories;
              if (!Array.isArray(categories)) continue;

              categories.forEach((category, index) => {
                if (!isRecord(category)) return;
                if (category.kind === LEGACY_OPERATING_KIND) {
                  category.kind = EXPENDITURE_KIND;
                  changed = true;
                }
                // Fill a missing order by array position; never overwrite an
                // existing numeric order (keeps the DCR idempotent + safe).
                if (typeof category.order !== 'number') {
                  category.order = index;
                  changed = true;
                }
              });
            }
            if (!changed) continue;

            await model.updateOne(
              { _id: rawId },
              { $set: { sections } },
              { runValidators: false },
            );
            updated += 1;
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
          `[${type}] Processed: ${processed}, updated: ${updated}`,
        );
      }

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260708-BUDGET-KIND-RELABEL] ${failures.length} doc(s) failed:`,
        );
        for (const f of failures) {
          logger.error('DCR', `  - ${f.type}#${f.id}: ${f.error}`);
        }
        throw new Error(
          `20260708-BUDGET-KIND-RELABEL failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260708-BUDGET-KIND-RELABEL completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260708-budget-kind-relabel.ts',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
