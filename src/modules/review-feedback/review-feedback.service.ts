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
import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';
import { EmailService } from '@common/email/services/email/email.service';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { ReviewFeedback } from '@common/database/models/review-feedback.model';
import { UserService } from '@modules/user/user.service';
import { AppLogger } from '@modules/app-logger/app-logger.service';

@Injectable()
export class ReviewFeedbackService {
  constructor(
    private readonly config: AppConfigService,
    private readonly userService: UserService,
    private readonly emailService: EmailService,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly reviewFeedbackRepository: ReviewFeedbackRepository,
    private readonly reviewFeedbackResponseRepository: ReviewFeedbackResponseRepository,
    private readonly logger: AppLogger,
  ) {}

  async addFeedback(data: IAddFeedbackParams) {
    const { transaction } = data;
    return this.reviewFeedbackRepository.create(data, transaction);
  }

  async getFeedbacks(documentId: string, data: PaginationDto) {
    const result = await this.reviewFeedbackRepository.findAndCountAll({
      page: data.page,
      limit: data.limit,
      subQuery: false,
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
    const feedback = await this.reviewFeedbackRepository.findOne(
      feedbackId,
      null,
      [
        { model: User, required: true },
        { model: OperationalPlanReview, required: true },
      ],
    );
    if (!feedback) {
      throw new NotFoundException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.FEEDBACK_NOT_FOUND,
      );
    }

    const feedbackResponse = await this.reviewFeedbackResponseRepository.create(
      {
        feedbackId,
        userId: user.id,
        content: response,
        leftBy: `${user.firstName} ${user.lastName}`,
      },
    );

    await this.sendResponseNotification(feedback, feedbackResponse);

    return feedbackResponse;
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

  async sendResponseNotification(
    feedback: ReviewFeedback,
    response: ReviewFeedbackResponse,
  ) {
    const operationalPlan = await this.operationPlanRepository.findOne(
      feedback.review.documentId,
    );
    const ccEmails = await this.userService.getExecutiveOrDelegatedByUser(
      feedback.userId,
    );
    try {
      await this.emailService.sendEmail(
        [feedback.user.email],
        {
          type: EmailTemplateType.RESPONSE_TO_FEEDBACK,
          data: {
            response: response.content,
            feedbackCreatedAt: feedback.createdAt,
            operationPlanName: operationalPlan.title,
            linkToResponse: `${this.config.clientUrl}/operational-plans/${operationalPlan._id}/review?show_feedback=true&response_id=${response.id}`,
          },
        },
        ccEmails,
      );
    } catch (err) {
      this.logger.error('Error sending email:', err);
    }
  }
}
