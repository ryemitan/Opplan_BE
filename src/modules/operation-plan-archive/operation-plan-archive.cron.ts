import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { OperationPlanArchiveService } from '@modules/operation-plan-archive/operation-plan-archive.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class OperationPlanArchiveCron {
  constructor(
    private readonly archiveService: OperationPlanArchiveService,
    private readonly logger: AppLogger,
  ) {}

  @Cron('0 14 * * *', { timeZone: 'UTC' })
  async runYearlyArchive(): Promise<void> {
    this.logger.log('OP_PLAN_YEARLY_ARCHIVE_STARTED');
    try {
      const result = await this.archiveService.archiveAutomatic();
      this.logger.log('OP_PLAN_YEARLY_ARCHIVE_FINISHED', result);
    } catch (err) {
      this.logger.error('OP_PLAN_YEARLY_ARCHIVE_FAILED', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
