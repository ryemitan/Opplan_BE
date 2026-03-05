import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { DepartmentModule } from '@modules/department/department.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { OperationalPlanReviewController } from '@modules/operational-plan-review/operational-plan-review.controller';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { ReviewFeedbackModule } from '@modules/review-feedback/review-feedback.module';
import { UserModule } from '@modules/user/user.module';
import { forwardRef, Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { DivisionModule } from '@modules/division/division.module';
import { OperationalPlanVersionModule } from '@modules/operational-plan-version/operational-plan-version.module';
import { ActivityDuplicateController } from './controllers/activity-duplicate.controller';
import { ActivityDuplicateDetectionService } from './services/activity-duplicate-detection.service';
import { ActivityDuplicate } from '@common/database/models/activity-duplicate.model';
import { ActivityDuplicationGroup } from '@common/database/models/activity-duplication-group.model';
import { ActivityDuplicateService } from '@modules/operational-plan-review/services/activity-duplicate.service';
import { ActivityDuplicateRepository } from '@modules/operational-plan-review/activity-duplicate.repository';
import { ActivityDuplicationGroupRepository } from '@modules/operational-plan-review/activity-duplication-group.repository';
import { SubsidiaryModule } from '@modules/subsidiary/subsidiary.module';

@Module({
  imports: [
    SequelizeModule.forFeature([
      OperationalPlanReview,
      ActivityDuplicate,
      ActivityDuplicationGroup,
    ]),
    UserModule,
    ReviewFeedbackModule,
    DepartmentModule,
    DivisionModule,
    SubsidiaryModule,
    forwardRef(() => OperationPlanModule),
    OperationalPlanVersionModule,
  ],
  providers: [
    OperationalPlanReviewService,
    OperationalPlanReviewRepository,
    ActivityDuplicateDetectionService,
    ActivityDuplicateService,
    ActivityDuplicationGroupRepository,
    ActivityDuplicateRepository,
  ],
  controllers: [OperationalPlanReviewController, ActivityDuplicateController],
  exports: [
    OperationalPlanReviewService,
    OperationalPlanReviewRepository,
    ActivityDuplicationGroupRepository,
    ActivityDuplicateRepository,
    ActivityDuplicateDetectionService,
    ActivityDuplicateService,
  ],
})
export class OperationalPlanReviewModule {}
