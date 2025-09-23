import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';

@Injectable()
export class ReviewFeedbackRepository extends PostgresAbstractRepository<ReviewFeedback> {
  constructor(
    @InjectModel(ReviewFeedback)
    private readonly reviewFeedbackModel: typeof ReviewFeedback,
  ) {
    super(reviewFeedbackModel);
  }
}
