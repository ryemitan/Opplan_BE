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
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { DashboardItemsDataRepository } from '@modules/operation-plan/repositories/dashboard-items-data.repository';
import { DashboardDataModel } from '@common/database/models/dashboard-data.model';
import { DashboardItemsDataModel } from '@common/database/models/dashboard-data-items.model';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuTableInfoModel } from '@common/database/models/stu-table-info.model';
import { StuInternalActivitiesModel } from '@common/database/models/stu-internal-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
import { StuUserActivitiesRepository } from '@modules/operation-plan/repositories/stu-user-activities.repository';
import { StuTableInfoRepository } from '@modules/operation-plan/repositories/stu-table-info.repository';
import { StuExternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-external-activities.repository';
import { StuInternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-internal-activities.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
    SequelizeModule.forFeature([
      StepInfo,
      DashboardDataModel,
      DashboardItemsDataModel,
      StuUserActivitiesModel,
      StuTableInfoModel,
      StuInternalActivitiesModel,
      StuExternalActivitiesModel,
    ]),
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
    StuUserActivitiesRepository,
    StuTableInfoRepository,
    StuExternalActivitiesRepository,
    StuInternalActivitiesRepository,
  ],
  controllers: [ProgressReportingController],
  exports: [ProgressReportingService],
})
export class ProgressReportingModule {}
