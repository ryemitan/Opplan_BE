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
import { StepInfoRepository } from '@modules/progress-reporting/step-info.repository';
import { SequelizeModule } from '@nestjs/sequelize';
import { StepInfo } from '@common/database/models/step-info.model';
import {
  DashboardData,
  DashboardDataSchema,
} from '@common/database/schemas/dashboard-data.schema';
import {
  DashboardItemsData,
  DashboardItemsDataSchema,
} from '@common/database/schemas/dashboard-items-data.schema';
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { DashboardItemsDataRepository } from '@modules/operation-plan/repositories/dashboard-items-data.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
      { name: DashboardData.name, schema: DashboardDataSchema },
      { name: DashboardItemsData.name, schema: DashboardItemsDataSchema },
    ]),
    SequelizeModule.forFeature([StepInfo]),
    UserModule,
    DivisionModule,
    DepartmentModule,
    ActivityModule,
  ],
  providers: [
    ProgressReportingService,
    OperationPlanRepository,
    StepInfoRepository,
    DashboardDataRepository,
    DashboardItemsDataRepository,
  ],
  controllers: [ProgressReportingController],
  exports: [ProgressReportingService],
})
export class ProgressReportingModule {}
