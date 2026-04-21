import { forwardRef, Module } from '@nestjs/common';
import { OperationPlanArchiveController } from '@modules/operation-plan-archive/operation-plan-archive.controller';
import { OperationPlanArchiveService } from '@modules/operation-plan-archive/operation-plan-archive.service';
import { OperationPlanArchiveCron } from '@modules/operation-plan-archive/operation-plan-archive.cron';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { SystemModule } from '@modules/system/system.module';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [forwardRef(() => OperationPlanModule), SystemModule, UserModule],
  controllers: [OperationPlanArchiveController],
  providers: [OperationPlanArchiveService, OperationPlanArchiveCron],
  exports: [OperationPlanArchiveService],
})
export class OperationPlanArchiveModule {}
