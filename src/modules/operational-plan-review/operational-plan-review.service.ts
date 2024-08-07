import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { OperationPlanRepository } from '@modules/operation-plan/operation-plan.repository';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Op } from 'sequelize';

@Injectable()
export class OperationalPlanReviewService {
  constructor(
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationalPlanReviewRepository: OperationalPlanReviewRepository,
  ) {}

  async createOpReviewRequest(
    documentId: string,
    requesterId: number,
    linkedReviewId: number = null,
  ) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
      );
    }

    const existedReview = await this.operationalPlanReviewRepository.findAll(
      null,
      {
        isClosed: false,
        status: {
          [Op.ne]: EOperationalPlanReviewStatus.REJECTED,
        },
      },
    );
    if (existedReview.length) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ACTIVE_REVIEW_IS_OPENED,
      );
    }

    return this.operationalPlanReviewRepository.create({
      documentId,
      requesterId,
      linkedReviewId,
      entityType: document.entityType,
      entityId: document.entityId,
    });
  }

  async getByOpPlanId(documentId: string) {
    return this.operationalPlanReviewRepository.findByDocumentId(documentId);
  }
}
