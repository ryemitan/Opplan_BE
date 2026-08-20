// scripts/run-dcrs.ts
// locally: npx ts-node -r tsconfig-paths/register src/common/dcr/run-dcrs.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@modules/app.module';
import { DataChangeRequestRepository } from '@modules/data-change-request/data-change-request.repository';
import { AppLogger } from '@modules/app-logger/app-logger.service';
// dcrs
import { DCR_20251104_OP_REVIEWS_UPDATE } from './dcrs/20251104-op-reviews-update.dcr';
import { DCR_20251106_OBJECTIVES_UPDATE_IN_OP } from './dcrs/20251106-objectives-update-in-op.dcr';
import { DCR_20260309_CLEANUP_ORPHAN_WORK_ENTITY_STEPS } from './dcrs/20260309-cleanup-orphan-work-entity-steps.dcr';
import { DCR_20260318_TABLE_RICH_FORMAT_MIGRATION } from './dcrs/20260318-table-rich-format-migration.dcr';
import { DCR_20260331_CLEANUP_STANDARD_USER_OP_COPIES } from './dcrs/20260331-cleanup-standard-user-op-copies.dcr';
import { DCR_20260429_SECTION_UIDS } from './dcrs/20260429-section-uids.dcr';
import { DCR_20260615_DEFAULT_OP_PLAN_TEMPLATE } from './dcrs/20260615-default-op-plan-template.dcr';
import { DCR_20260616_SECTION_IDENTITY_BACKFILL } from './dcrs/20260616-section-identity-backfill.dcr';
import { DCR_20260702_BUDGET_TREE_MIGRATION } from './dcrs/20260702-budget-tree-migration.dcr';
import { DCR_20260708_BUDGET_KIND_RELABEL } from './dcrs/20260708-budget-kind-relabel.dcr';
import { DCR_20260713_SUBSIDIARY_VISIBILITY_BACKFILL } from './dcrs/20260713-subsidiary-visibility-backfill.dcr';
import { DCR_20260720_DEFAULT_TEMPLATE_MIGRATION } from './dcrs/20260720-default-template-migration.dcr';
import { DCR_20260805_RESTORE_DEFAULT_TEMPLATE_FLAGS } from './dcrs/20260805-restore-default-template-flags.dcr';
import { DCR_20260810_RESTORE_STANDARD_TEMPLATE_STRUCTURE } from './dcrs/20260810-restore-standard-template-structure.dcr';
import { DCR_20260813_BACKFILL_SECTION_TABLES } from './dcrs/20260813-backfill-section-tables.dcr';
import { DCR_20260814_MIGRATE_SECTION_TABLE_TO_TABLES } from './dcrs/20260814-migrate-section-table-to-tables.dcr';
import { DCR_20260815_BACKFILL_ELEMENT_LABELS } from './dcrs/20260815-backfill-element-labels.dcr';
import { DCR_20260816_NULL_SPURIOUS_SECTION_ARRAYS } from './dcrs/20260816-null-spurious-section-arrays.dcr';
import { DCR_20260819_BACKFILL_MANPOWER_DIVISION_COLUMN } from './dcrs/20260819-backfill-manpower-division-column.dcr';
import { DCR_20260819_BACKFILL_TEMPLATE_WORK_PROGRAMME_PILLARS } from './dcrs/20260819-backfill-template-work-programme-pillars.dcr';
import { DCR_20260820_RESTORE_TEMPLATE_LEGACY_BUDGET } from './dcrs/20260820-restore-template-legacy-budget.dcr';

const DCRS = [
  DCR_20251104_OP_REVIEWS_UPDATE,
  DCR_20251106_OBJECTIVES_UPDATE_IN_OP,
  DCR_20260309_CLEANUP_ORPHAN_WORK_ENTITY_STEPS,
  DCR_20260318_TABLE_RICH_FORMAT_MIGRATION,
  DCR_20260331_CLEANUP_STANDARD_USER_OP_COPIES,
  DCR_20260429_SECTION_UIDS,
  DCR_20260615_DEFAULT_OP_PLAN_TEMPLATE,
  DCR_20260616_SECTION_IDENTITY_BACKFILL,
  DCR_20260702_BUDGET_TREE_MIGRATION,
  DCR_20260708_BUDGET_KIND_RELABEL,
  DCR_20260713_SUBSIDIARY_VISIBILITY_BACKFILL,
  DCR_20260720_DEFAULT_TEMPLATE_MIGRATION,
  DCR_20260805_RESTORE_DEFAULT_TEMPLATE_FLAGS,
  DCR_20260810_RESTORE_STANDARD_TEMPLATE_STRUCTURE,
  DCR_20260813_BACKFILL_SECTION_TABLES,
  DCR_20260814_MIGRATE_SECTION_TABLE_TO_TABLES,
  DCR_20260815_BACKFILL_ELEMENT_LABELS,
  DCR_20260816_NULL_SPURIOUS_SECTION_ARRAYS,
  DCR_20260819_BACKFILL_MANPOWER_DIVISION_COLUMN,
  DCR_20260819_BACKFILL_TEMPLATE_WORK_PROGRAMME_PILLARS,
  DCR_20260820_RESTORE_TEMPLATE_LEGACY_BUDGET,
].sort((a, b) => a.key.localeCompare(b.key));

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(AppLogger);
  const dataChangeRequestRepo = app.get(DataChangeRequestRepository);

  try {
    logger.log('DCR', 'Starting Data Change Requests execution.');

    for (const dcr of DCRS) {
      const alreadyDone = await dataChangeRequestRepo.exists(dcr.key);
      if (alreadyDone) {
        logger.log('DCR', `Skipping DCR ${dcr.key}, already executed.`);
        continue;
      }

      logger.log('DCR', `Executing DCR ${dcr.key}...`);
      try {
        await dcr.run(app);
        await dataChangeRequestRepo.markAsDone(dcr.key);
        logger.log('DCR', `DCR ${dcr.key} executed successfully.`);
      } catch (error) {
        const err = error as Error;
        logger.error('DCR', `DCR ${dcr.key} failed.`);
        logger.error('DCR', err.stack ?? err.message);
        process.exitCode = 1;
        break;
      }
    }
    logger.log('DCR', 'Data Change Requests execution completed.');
  } catch (error) {
    const err = error as Error;
    logger.error('DCR', `Data Change Requests execution failed.`);
    logger.error('DCR', err.stack ?? err.message);
    process.exitCode = 1;
  } finally {
    logger.log('DCR', 'Exit code: ' + process.exitCode);
    await app.close();
  }
}

run()
  .then(() => {
    const code = process.exitCode ?? 0;
    process.exit(code);
  })
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error('DCR Top level error:', error);
    process.exit(1);
  });
