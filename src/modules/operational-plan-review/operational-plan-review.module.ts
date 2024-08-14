import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { DepartmentModule } from '@modules/department/department.module';
import { OperationPlanModule } from '@modules/operation-plan/operation-plan.module';
import { OperationalPlanReviewController } from '@modules/operational-plan-review/operational-plan-review.controller';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { OperationalPlanReviewService } from '@modules/operational-plan-review/operational-plan-review.service';
import { ReviewFeedbackModule } from '@modules/review-feedback/review-feedback.module';
import { UserModule } from '@modules/user/user.module';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

@Module({
  imports: [
    SequelizeModule.forFeature([OperationalPlanReview]),
    UserModule,
    OperationPlanModule,
    ReviewFeedbackModule,
    DepartmentModule,
  ],
  providers: [OperationalPlanReviewService, OperationalPlanReviewRepository],
  controllers: [OperationalPlanReviewController],
  exports: [OperationalPlanReviewService],
})
export class OperationalPlanReviewModule {}
