import { Module } from '@nestjs/common';
import { ProgressReportingController } from '@modules/progress-reporting/progress-reporting.controller';
import { ProgressReportingService } from '@modules/progress-reporting/progress-reporting.service';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationPlan,
  OperationPlanSchema,
} from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { UserModule } from '@modules/user/user.module';
import { DivisionModule } from '@modules/division/division.module';
import { DepartmentModule } from '@modules/department/department.module';
import { ActivityModule } from '@modules/activity/activity.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
    UserModule,
    DivisionModule,
    DepartmentModule,
    ActivityModule,
  ],
  providers: [ProgressReportingService, OperationPlanRepository],
  controllers: [ProgressReportingController],
})
export class ProgressReportingModule {}
