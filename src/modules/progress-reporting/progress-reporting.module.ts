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
import { SequelizeModule } from '@nestjs/sequelize';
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
import { HdExternalActivityModel } from '@common/database/models/hd-external-activities.model';
import { HdExternalActivitiesRepository } from '@modules/operation-plan/repositories/hd-external-activities.repository';
import { HdItemsDataModel } from '@common/database/models/hd-items-data.model';
import { HdItemsDataRepository } from '@modules/operation-plan/repositories/hd-items-data.repository';
import { HdOtherActivitiesModel } from '@common/database/models/hd-other-activities.model';
import { HdOtherActivitiesRepository } from '@modules/operation-plan/repositories/hd-other-activities.repository';
import { HdTopInfoModel } from '@common/database/models/hd-top-info.model';
import { HdTopInfoRepository } from '@modules/operation-plan/repositories/hd-top-info.repository';
import { HdTotalActivitiesModel } from '@common/database/models/hd-total-activities.model';
import { HdTotalActivitiesRepository } from '@modules/operation-plan/repositories/hd-total-activities.repository';
import { HdTableInfoModel } from '@common/database/models/hd-table-info.model';
import { HdTableInfoRepository } from '@modules/operation-plan/repositories/hd-table-info.repository';
import { MdExternalActivitiesModel } from '@common/database/models/md-external-activities.model';
import { MdExternalActivitiesRepository } from '@modules/operation-plan/repositories/md-external-activities.repository';
import { MdOtherActivitiesModel } from '@common/database/models/md-other-activities.model';
import { MdOtherActivitiesRepository } from '@modules/operation-plan/repositories/md-other-activities.repository';
import { MdTotalActivitiesModel } from '@common/database/models/md-total-activities.model';
import { MdTotalActivitiesRepository } from '@modules/operation-plan/repositories/md-total-activities.repository';
import { MdItemsDataModel } from '@common/database/models/md-items-data.model';
import { MdItemsDataRepository } from '@modules/operation-plan/repositories/md-items-data.repository';
import { MdTableInfoModel } from '@common/database/models/md-table-info.model';
import { MdTableInfoRepository } from '@modules/operation-plan/repositories/md-table-info.repository';
import { MdTopInfoModel } from '@common/database/models/md-top-info.model';
import { MdTopInfoRepository } from '@modules/operation-plan/repositories/md-top-info.repository';
import { ExItemsDataRepository } from '@modules/operation-plan/repositories/ex-items-data.repository';
import { ExGeneralMetricsRepository } from '@modules/operation-plan/repositories/ex-general-metrics.repository';
import { ExTopInfoRepository } from '@modules/operation-plan/repositories/ex-top-info.repository';
import { ExItemsDataModel } from '@common/database/models/ex-items-data.model';
import { ExGeneralMetricsModel } from '@common/database/models/ex-general-metrics.model';
import { ExTopInfoModel } from '@common/database/models/ex-top-info.model';
import { WorkEntityStepInfo } from '@common/database/models/work-entity-step-info.model';
import { WorkEntityModule } from '@modules/work-entity/work-entity.module';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';
import { WorkEntityStepInfoRepository } from './work-entity-step-info.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
    SequelizeModule.forFeature([
      WorkEntityStepInfo,
      DashboardDataModel,
      DashboardItemsDataModel,
      StuUserActivitiesModel,
      StuTableInfoModel,
      StuInternalActivitiesModel,
      StuExternalActivitiesModel,
      HdExternalActivityModel,
      HdItemsDataModel,
      HdOtherActivitiesModel,
      HdTopInfoModel,
      HdTotalActivitiesModel,
      HdTableInfoModel,
      MdExternalActivitiesModel,
      MdOtherActivitiesModel,
      MdTotalActivitiesModel,
      MdItemsDataModel,
      MdTableInfoModel,
      MdTopInfoModel,
      ExItemsDataModel,
      ExGeneralMetricsModel,
      ExTopInfoModel,
    ]),
    UserModule,
    DivisionModule,
    DepartmentModule,
    WorkEntityModule,
    AssessmentLevelModule,
  ],
  providers: [
    ProgressReportingService,
    OperationPlanRepository,
    DashboardDataRepository,
    DashboardItemsDataRepository,
    StuUserActivitiesRepository,
    StuTableInfoRepository,
    StuExternalActivitiesRepository,
    StuInternalActivitiesRepository,
    HdExternalActivitiesRepository,
    HdItemsDataRepository,
    HdOtherActivitiesRepository,
    HdTopInfoRepository,
    HdTotalActivitiesRepository,
    HdTableInfoRepository,
    MdExternalActivitiesRepository,
    MdOtherActivitiesRepository,
    MdTotalActivitiesRepository,
    MdItemsDataRepository,
    MdTableInfoRepository,
    MdTopInfoRepository,
    ExItemsDataRepository,
    ExGeneralMetricsRepository,
    ExTopInfoRepository,
    WorkEntityStepInfoRepository,
  ],
  controllers: [ProgressReportingController],
  exports: [ProgressReportingService],
})
export class ProgressReportingModule {}
