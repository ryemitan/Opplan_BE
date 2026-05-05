import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { OperationPlanCommentNotificationService } from '@modules/operation-plan/operation-plan-comment-notification.service';

@Injectable()
export class OperationPlanCommentNotificationCron {
  constructor(
    private readonly notificationService: OperationPlanCommentNotificationService,
    private readonly logger: AppLogger,
  ) {}

  @Cron('*/30 * * * * *')
  async flushCommentNotificationBatches(): Promise<void> {
    try {
      await this.notificationService.flushDueBatches();
    } catch (err) {
      this.logger.error('COMMENT_NOTIFICATION_CRON_FAILED', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
