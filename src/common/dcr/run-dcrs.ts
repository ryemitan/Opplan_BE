// scripts/run-dcrs.ts
// locally: npx ts-node -r tsconfig-paths/register src/common/dcr/run-dcrs.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from '@modules/app.module';
import { DataChangeRequestRepository } from '@modules/data-change-request/data-change-request.repository';
import { AppLogger } from '@modules/app-logger/app-logger.service';
// dcrs
import { DCR_20251104_OP_REVIEWS_UPDATE } from './dcrs/20251104-op-reviews-update.dcr';
import { DCR_20251106_OBJECTIVES_UPDATE_IN_OP } from './dcrs/20251106-objectives-update-in-op.dcr';

const DCRS = [
  DCR_20251104_OP_REVIEWS_UPDATE,
  DCR_20251106_OBJECTIVES_UPDATE_IN_OP,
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
        logger.error('DCR', `DCR ${dcr.key} failed.`);
        logger.error('DCR', (error as Error).message);
        process.exitCode = 1;
        break;
      }
    }
    logger.log('DCR', 'Data Change Requests execution completed.');
  } catch (error) {
    logger.error('DCR', `Data Change Requests execution failed.`);
    logger.error('DCR', (error as Error).message);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

run();
