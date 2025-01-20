import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { ReviewFeedbackRepository } from '@modules/review-feedback/repositories/review-feedback.repository';
import { ReviewFeedbackService } from '@modules/review-feedback/review-feedback.service';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ReviewFeedbackResponseRepository } from '@modules/review-feedback/repositories/review-feedback-response.repository';
import { ReviewFeedbackResponse } from '@common/database/models/review-feedback-response.model';

@Module({
  imports: [
    SequelizeModule.forFeature([ReviewFeedback, ReviewFeedbackResponse]),
  ],
  providers: [
    ReviewFeedbackService,
    ReviewFeedbackRepository,
    ReviewFeedbackResponseRepository,
  ],
  exports: [ReviewFeedbackService],
})
export class ReviewFeedbackModule {}
