import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { ReviewFeedbackRepository } from '@modules/review-feedback/review-feedback.repository';
import { ReviewFeedbackService } from '@modules/review-feedback/review-feedback.service';
import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';

@Module({
  imports: [SequelizeModule.forFeature([ReviewFeedback])],
  providers: [ReviewFeedbackService, ReviewFeedbackRepository],
  exports: [ReviewFeedbackService],
})
export class ReviewFeedbackModule {}
