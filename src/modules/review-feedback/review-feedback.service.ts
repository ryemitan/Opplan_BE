import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { User } from '@common/database/models/user.model';
import { PaginationDto } from '@common/validation/common.dto';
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
    userId: number,
    content: string,
    transaction: Transaction,
  ) {
    return this.reviewFeedbackRepository.create(
      {
        userId,
        reviewId,
        content,
      },
      transaction,
    );
  }

  async getFeedbacks(documentId: string, data: PaginationDto) {
    const result = await this.reviewFeedbackRepository.findAndCountAll({
      page: data.page,
      limit: data.limit,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: OperationalPlanReview,
          where: { documentId },
        },
        {
          model: User,
          attributes: ['id', 'firstName', 'lastName'],
        },
      ],
    });

    return {
      count: result.count,
      rows: result.rows.map((feedback) => {
        const { review, ...rest } = feedback.toJSON();
        return rest;
      }),
    };
  }
}
