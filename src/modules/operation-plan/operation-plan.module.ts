import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OperationPlanController } from '@modules/operation-plan/operation-plan.controller';
import {
  OperationPlanSchema,
  OperationPlan,
} from '@common/database/schemas/operation-plan.schema';
import { DepartmentModule } from '@modules/department/department.module';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { DivisionModule } from '@modules/division/division.module';
import { UserModule } from '@modules/user/user.module';
import { FileModule } from '@modules/file/file.module';
import {
  OperationPlanImage,
  OperationPlanImageSchema,
} from '@common/database/schemas/operation-plan-image.schema';
import { OperationPlanImageRepository } from '@modules/operation-plan/repositories/operation-plan-image.repository';
import { ObjectiveModule } from '@modules/objective/objective.module';
import { AssessmentLevelModule } from '@modules/assessment-level/assessment.level.module';
import { UnitModule } from '@modules/unit/unit.module';
import { SequelizeModule } from '@nestjs/sequelize';
import { Measure } from '@common/database/models/measure.model';
import { OperationPlanToMeasureModule } from '@modules/operation-plan-to-measure/operation-plan-to-measure.module';
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { OperationalPlanVersionModule } from '@modules/operational-plan-version/operational-plan-version.module';
import { PdfModule } from '@modules/pdf/pdf.module';
import {
  OperationalPlanCopySchema,
  OperationPlanCopy,
} from '@common/database/schemas/operation-plan-copy.schema';
import {
  OperationPlanComment,
  OperationPlanCommentSchema,
} from '@common/database/schemas/operation-plan-comment.schema';
import {
  CommentNotificationBatch,
  CommentNotificationBatchSchema,
} from '@common/database/schemas/comment-notification-batch.schema';
import {
  CommentNotificationSentEvent,
  CommentNotificationSentEventSchema,
} from '@common/database/schemas/comment-notification-sent-event.schema';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OperationPlanCommentRepository } from '@modules/operation-plan/repositories/operation-plan-comment.repository';
import { OPRedisModule } from '@modules/redis/redis.module';
import { OperationPlanEventService } from '@modules/operation-plan/operation-plan-event.service';
import { ProgressReportingModule } from '@modules/progress-reporting/progress-reporting.module';
import { DashboardItemsDataRepository } from '@modules/operation-plan/repositories/dashboard-items-data.repository';
import { OpAttachment } from '@common/database/models/op-attachment.model';
import { OpAttachmentRepository } from '@modules/operation-plan/repositories/op-attachment.repository';
import { forwardRef } from '@nestjs/common';
import { OperationalPlanReviewModule } from '@modules/operational-plan-review/operational-plan-review.module';
import { DashboardDataModel } from '@common/database/models/dashboard-data.model';
import { DashboardItemsDataModel } from '@common/database/models/dashboard-data-items.model';
import { StuUserActivitiesRepository } from '@modules/operation-plan/repositories/stu-user-activities.repository';
import { StuTableInfoRepository } from '@modules/operation-plan/repositories/stu-table-info.repository';
import { StuExternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-external-activities.repository';
import { StuInternalActivitiesRepository } from '@modules/operation-plan/repositories/stu-internal-activities.repository';
import { StuUserActivitiesModel } from '@common/database/models/stu-user-activities.model';
import { StuTableInfoModel } from '@common/database/models/stu-table-info.model';
import { StuInternalActivitiesModel } from '@common/database/models/stu-internal-activities.model';
import { StuExternalActivitiesModel } from '@common/database/models/stu-external-activities.model';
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
import { JobTitleModule } from '@modules/job-title/job-title.module';
import { ExGeneralMetricsRepository } from './repositories/ex-general-metrics.repository';
import { ExItemsDataRepository } from './repositories/ex-items-data.repository';
import { ExTopInfoRepository } from './repositories/ex-top-info.repository';
import { ExItemsDataModel } from '@common/database/models/ex-items-data.model';
import { ExGeneralMetricsModel } from '@common/database/models/ex-general-metrics.model';
import { ExTopInfoModel } from '@common/database/models/ex-top-info.model';
import { DashboardObjectiveDataModel } from '@common/database/models/dashboard-objective-data.model';
import { DashboardObjectiveDataRepository } from './repositories/dashboard-objective-data.repository';
import { HdObjectiveRepository } from './repositories/hd-objective.repository';
import { MdObjectiveRepository } from './repositories/md-objective.repository';
import { HdObjectiveModel } from '@common/database/models/hd-objectives.model';
import { MdObjectiveModel } from '@common/database/models/md-objectives.model';
import { OperationPlanValidationService } from './operation-plan-validation.service';
import { OperationPlanCommentService } from './operation-plan-comment.service';
import { OperationPlanCommentNotificationService } from './operation-plan-comment-notification.service';
import { OperationPlanCommentNotificationCron } from './operation-plan-comment-notification.cron';
import { CommentNotificationBatchRepository } from './repositories/comment-notification-batch.repository';
import { CommentNotificationSentEventRepository } from './repositories/comment-notification-sent-event.repository';
import { OPERATION_PLAN_SERVICE_TOKEN } from './const/operation-plan-service.token';
import { WorkProgramModule } from '@modules/work-program/work-program.module';
import { WorkProgramToSubsidiary } from '@common/database/models/work-programs-to-subsidiaries.model';
import { WorkEntityModule } from '@modules/work-entity/work-entity.module';
import { SubsidiaryModule } from '@modules/subsidiary/subsidiary.module';
import { OpPlanTemplateModule } from '@modules/op-plan-template/op-plan-template.module';

@Module({
  imports: [
    forwardRef(() => OperationalPlanReviewModule),
    SequelizeModule.forFeature([
      Measure,
      OpAttachment,
      WorkProgramToSubsidiary,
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
      DashboardObjectiveDataModel,
      HdObjectiveModel,
      MdObjectiveModel,
    ]),
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
      { name: OperationPlanImage.name, schema: OperationPlanImageSchema },
      { name: OperationPlanCopy.name, schema: OperationalPlanCopySchema },
      { name: OperationPlanComment.name, schema: OperationPlanCommentSchema },
      {
        name: CommentNotificationBatch.name,
        schema: CommentNotificationBatchSchema,
      },
      {
        name: CommentNotificationSentEvent.name,
        schema: CommentNotificationSentEventSchema,
      },
    ]),
    DepartmentModule,
    DivisionModule,
    UserModule,
    FileModule,
    ObjectiveModule,
    AssessmentLevelModule,
    UnitModule,
    OperationPlanToMeasureModule,
    OperationalPlanVersionModule,
    PdfModule,
    OPRedisModule,
    ProgressReportingModule,
    JobTitleModule,
    WorkProgramModule,
    WorkEntityModule,
    SubsidiaryModule,
    forwardRef(() => OpPlanTemplateModule),
  ],
  providers: [
    OperationPlanRepository,
    OperationPlanService,
    {
      provide: OPERATION_PLAN_SERVICE_TOKEN,
      useExisting: OperationPlanService,
    },
    OperationPlanEventService,
    OperationPlanImageRepository,
    OperationPlanCopyRepository,
    OperationPlanCommentRepository,
    OperationPlanCommentService,
    CommentNotificationBatchRepository,
    CommentNotificationSentEventRepository,
    OperationPlanCommentNotificationService,
    OperationPlanCommentNotificationCron,
    OperationPlanValidationService,
    DashboardDataRepository,
    DashboardItemsDataRepository,
    OpAttachmentRepository,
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
    ExGeneralMetricsRepository,
    ExItemsDataRepository,
    ExTopInfoRepository,
    DashboardObjectiveDataRepository,
    HdObjectiveRepository,
    MdObjectiveRepository,
  ],
  controllers: [OperationPlanController],
  exports: [
    OperationPlanRepository,
    OperationPlanService,
    OperationPlanValidationService,
    OperationPlanCopyRepository,
    OperationPlanCommentService,
  ],
})
export class OperationPlanModule {}
