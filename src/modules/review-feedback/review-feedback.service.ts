import { ReviewFeedbackRepository } from '@modules/review-feedback/review-feedback.repository';
import { Injectable } from '@nestjs/common';
import { Transaction } from 'sequelize';

@Injectable()
export class ReviewFeedbackService {
  constructor(
    private readonly reviewFeedbackRepository: ReviewFeedbackRepository,
  ) {}

  async addFeedback(
    reviewId: number,
    content: string,
    transaction: Transaction,
  ) {
    return this.reviewFeedbackRepository.create(
      {
        reviewId,
        content,
      },
      transaction,
    );
  }
}
