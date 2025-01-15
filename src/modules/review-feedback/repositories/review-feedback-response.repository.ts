import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { ReviewFeedbackResponse } from '@common/database/models/review-feedback-response.model';

@Injectable()
export class ReviewFeedbackResponseRepository extends PostgresAbstractRepository<ReviewFeedbackResponse> {
  constructor(
    @InjectModel(ReviewFeedbackResponse)
    private readonly reviewFeedbackResponseModel: typeof ReviewFeedbackResponse,
  ) {
    super(reviewFeedbackResponseModel);
  }
}
