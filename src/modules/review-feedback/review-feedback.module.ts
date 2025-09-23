import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { ReviewFeedbackRepository } from '@modules/review-feedback/repositories/review-feedback.repository';
import { ReviewFeedbackService } from '@modules/review-feedback/review-feedback.service';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ReviewFeedbackResponseRepository } from '@modules/review-feedback/repositories/review-feedback-response.repository';
import { ReviewFeedbackResponse } from '@common/database/models/review-feedback-response.model';
import { MongooseModule } from '@nestjs/mongoose';
import {
  OperationPlan,
  OperationPlanSchema,
} from '@common/database/schemas/operation-plan.schema';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { UserModule } from '@modules/user/user.module';

@Module({
  imports: [
    UserModule,
    SequelizeModule.forFeature([ReviewFeedback, ReviewFeedbackResponse]),
    MongooseModule.forFeature([
      { name: OperationPlan.name, schema: OperationPlanSchema },
    ]),
  ],
  providers: [
    ReviewFeedbackService,
    ReviewFeedbackRepository,
    ReviewFeedbackResponseRepository,
    OperationPlanRepository,
  ],
  exports: [ReviewFeedbackService],
})
export class ReviewFeedbackModule {}
