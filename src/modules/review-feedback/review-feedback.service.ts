import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { PaginationDto } from '@common/validation/common.dto';
import { ReviewFeedbackRepository } from '@modules/review-feedback/repositories/review-feedback.repository';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IAddFeedbackParams } from '@modules/review-feedback/interfaces/add-feedback-params.interface';
import { ReviewFeedbackResponseRepository } from '@modules/review-feedback/repositories/review-feedback-response.repository';
import { User } from '@common/database/models/user.model';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { ReviewFeedbackResponse } from '@common/database/models/review-feedback-response.model';

@Injectable()
export class ReviewFeedbackService {
  constructor(
    private readonly reviewFeedbackRepository: ReviewFeedbackRepository,
    private readonly reviewFeedbackResponseRepository: ReviewFeedbackResponseRepository,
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
        {
          model: ReviewFeedbackResponse,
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

  async addResponse(feedbackId: number, response: string, user: User) {
    const feedback = await this.reviewFeedbackRepository.findOne(feedbackId);
    if (!feedback) {
      throw new NotFoundException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.FEEDBACK_NOT_FOUND,
      );
    }

    return this.reviewFeedbackResponseRepository.create({
      feedbackId,
      userId: user.id,
      content: response,
      leftBy: `${user.firstName} ${user.lastName}`,
    });
  }

  async editResponse(id: number, response: string, user: User) {
    const feedbackResponse =
      await this.reviewFeedbackResponseRepository.findOne(id);
    if (!feedbackResponse) {
      throw new NotFoundException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.REVIEW_FEEDBACK_NOT_FOUND,
      );
    }

    if (feedbackResponse.userId !== user.id) {
      throw new ForbiddenException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.FORBIDDEN_TO_MANIPULATE_WITH_FEEDBACK_RESPONSE,
      );
    }

    await feedbackResponse.update({ content: response });
  }

  async deleteResponse(id: number, user: User) {
    const feedbackResponse =
      await this.reviewFeedbackResponseRepository.findOne(id);
    if (!feedbackResponse) {
      throw new NotFoundException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.REVIEW_FEEDBACK_NOT_FOUND,
      );
    }

    if (feedbackResponse.userId !== user.id) {
      throw new ForbiddenException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.FORBIDDEN_TO_MANIPULATE_WITH_FEEDBACK_RESPONSE,
      );
    }

    await feedbackResponse.destroy();
  }
}
