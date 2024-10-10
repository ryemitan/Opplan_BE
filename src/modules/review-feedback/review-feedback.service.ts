import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { PaginationDto } from '@common/validation/common.dto';
import { ReviewFeedbackRepository } from '@modules/review-feedback/review-feedback.repository';
import { Injectable } from '@nestjs/common';
import { IAddFeedbackParams } from '@modules/review-feedback/interfaces/add-feedback-params.interface';

@Injectable()
export class ReviewFeedbackService {
  constructor(
    private readonly reviewFeedbackRepository: ReviewFeedbackRepository,
  ) {}

  async addFeedback(data: IAddFeedbackParams) {
    const { transaction } = data;
    return this.reviewFeedbackRepository.create(data, transaction);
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
