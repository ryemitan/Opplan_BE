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
import { OPRedisModule } from '@modules/redis/redis.module';

@Module({
  imports: [
    SequelizeModule.forFeature([OperationalPlanReview]),
    UserModule,
    ReviewFeedbackModule,
    DepartmentModule,
    DivisionModule,
    forwardRef(() => OperationPlanModule),
    OperationalPlanVersionModule,
  ],
  providers: [OperationalPlanReviewService, OperationalPlanReviewRepository],
  controllers: [OperationalPlanReviewController],
  exports: [OperationalPlanReviewService, OperationalPlanReviewRepository],
})
export class OperationalPlanReviewModule {}
