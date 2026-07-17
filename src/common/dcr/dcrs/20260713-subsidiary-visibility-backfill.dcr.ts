import { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OpPlanTemplate } from '@common/database/schemas/op-plan-template.schema';
import { applySubsidiaryVisibilityBackfill } from '@modules/op-plan-template/utils/subsidiary-visibility-backfill.util';

/**
 * Backfills the AOP-6736 `visibleForSubsidiary` flag on every existing
 * `op_plan_template` document. Sections/items written before the flag existed
 * carry no value; this stamps them so their invariants hold before any reader
 * relies on the flag:
 *  - the Work Programmes element and the section containing it -> true (the
 *    story's migration note: 2024/2025/2026 templates keep their Work
 *    Programmes section visible for Subsidiaries),
 *  - the incompatible elements (OP Plan Elements, Manpower Table, Budget) ->
 *    false regardless of any stored value,
 *  - every other absent flag -> false; explicit compatible flags preserved.
 *
 * Runs over ALL templates (published and unpublished), a deliberate superset
 * of the published-years migration note so drafts also satisfy the flag
 * invariants on their next read/save — mirroring the all-documents sweep of
 * 20260616-section-identity-backfill. Idempotent: only documents the util
 * actually changes are written back, so a re-run is a no-op.
 */
export const DCR_20260713_SUBSIDIARY_VISIBILITY_BACKFILL = {
  key: '20260713-SUBSIDIARY-VISIBILITY-BACKFILL',

  run: async (app: INestApplicationContext) => {
    const logger = app.get(AppLogger);

    try {
      logger.log(
        'DCR',
        'Running DCR: 20260713-subsidiary-visibility-backfill.ts',
      );

      const model = app.get<Model<OpPlanTemplate>>(
        getModelToken(OpPlanTemplate.name),
      );

      const failures: Array<{ id: string; error: string }> = [];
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
          const sections = (doc as { sections?: unknown }).sections;
          const { changed, fieldsUpdated } =
            applySubsidiaryVisibilityBackfill(sections);
          if (!changed) continue;

          await model.updateOne(
            { _id: rawId },
            { $set: { sections } },
            { runValidators: false },
          );
          modified += 1;
          totalFieldsUpdated += fieldsUpdated;
        } catch (error) {
          failures.push({
            id: documentId,
            error: (error as Error).message,
          });
        }
      }

      logger.log(
        'DCR',
        `[op_plan_template] Processed: ${processed}, modified: ${modified}, fields updated: ${totalFieldsUpdated}`,
      );

      if (failures.length > 0) {
        logger.error(
          'DCR',
          `[20260713-SUBSIDIARY-VISIBILITY-BACKFILL] ${failures.length} doc(s) failed:`,
        );
        for (const f of failures) {
          logger.error('DCR', `  - op_plan_template#${f.id}: ${f.error}`);
        }
        throw new Error(
          `20260713-SUBSIDIARY-VISIBILITY-BACKFILL failed for ${failures.length} document(s) — see log above`,
        );
      }

      logger.log('DCR', '20260713-SUBSIDIARY-VISIBILITY-BACKFILL completed.');
    } catch (error) {
      logger.error(
        'DCR',
        'Error while running DCR: 20260713-subsidiary-visibility-backfill.ts',
      );
      logger.error('DCR', (error as Error).message);
      throw error;
    }
  },
};
