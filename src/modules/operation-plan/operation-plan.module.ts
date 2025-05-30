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
import { ActivityModule } from '@modules/activity/activity.module';
import { UnitModule } from '@modules/unit/unit.module';
import { SequelizeModule } from '@nestjs/sequelize';
import { Measure } from '@common/database/models/measure.model';
import { OperationPlanToMeasureModule } from '@modules/operation-plan-to-measure/operation-plan-to-measure.module';
import {
  DashboardData,
  DashboardDataSchema,
} from '@common/database/schemas/dashboard-data.schema';
import { DashboardDataRepository } from '@modules/operation-plan/repositories/dashboard-data.repository';
import { OperationalPlanVersionModule } from '@modules/operational-plan-version/operational-plan-version.module';
import { PdfModule } from '@modules/pdf/pdf.module';
import {
  OperationalPlanCopySchema,
  OperationPlanCopy,
} from '@common/database/schemas/operation-plan-copy.schema';
import { OperationPlanCopyRepository } from '@modules/operation-plan/repositories/operation-plan-copy.repository';
import { OPRedisModule } from '@modules/redis/redis.module';
import { OperationPlanEventService } from '@modules/operation-plan/operation-plan-event.service';
import { ProgressReportingModule } from '@modules/progress-reporting/progress-reporting.module';
import {
  DashboardItemsData,
  DashboardItemsDataSchema,
} from '@common/database/schemas/dashboard-items-data.schema';
import { DashboardItemsDataRepository } from '@modules/operation-plan/repositories/dashboard-items-data.repository';
import { OpAttachment } from '@common/database/models/op-attachment.model';
import { OpAttachmentRepository } from '@modules/operation-plan/repositories/op-attachment.repository';
import { forwardRef } from '@nestjs/common';
import { OperationalPlanReviewModule } from '@modules/operational-plan-review/operational-plan-review.module';

@Module({
  imports: [
    forwardRef(() => OperationalPlanReviewModule),
    SequelizeModule.forFeature([Measure, OpAttachment]),
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
      { name: OperationPlanImage.name, schema: OperationPlanImageSchema },
      { name: DashboardData.name, schema: DashboardDataSchema },
      { name: OperationPlanCopy.name, schema: OperationalPlanCopySchema },
      { name: DashboardItemsData.name, schema: DashboardItemsDataSchema },
    ]),
    DepartmentModule,
    DivisionModule,
    UserModule,
    FileModule,
    ObjectiveModule,
    AssessmentLevelModule,
    ActivityModule,
    UnitModule,
    OperationPlanToMeasureModule,
    OperationalPlanVersionModule,
    PdfModule,
    OPRedisModule,
    ProgressReportingModule,
  ],
  providers: [
    OperationPlanRepository,
    OperationPlanService,
    OperationPlanEventService,
    OperationPlanImageRepository,
    OperationPlanCopyRepository,
    DashboardDataRepository,
    DashboardItemsDataRepository,
    OpAttachmentRepository,
  ],
  controllers: [OperationPlanController],
  exports: [OperationPlanRepository, OperationPlanService],
})
export class OperationPlanModule {}
