import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { PostgresAbstractRepository } from '@common/helpers/postgres-abstract.repository';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Attributes, Transaction, WhereOptions } from 'sequelize';
import { User } from '@common/database/models/user.model';
import { EOperationalPlanReviewStage } from './enums/operational-plan-review-stage.enum';

@Injectable()
export class OperationalPlanReviewRepository extends PostgresAbstractRepository<OperationalPlanReview> {
  constructor(
    @InjectModel(OperationalPlanReview)
    private readonly operationalPlanReviewModel: typeof OperationalPlanReview,
  ) {
    super(operationalPlanReviewModel);
  }

  async findReview(data: {
    include?: object[];
    where?: WhereOptions<Attributes<OperationalPlanReview>>;
    transaction?: Transaction;
    throwError?: boolean;
  }): Promise<OperationalPlanReview> {
    return this.operationalPlanReviewModel.findOne({
      transaction: data.transaction,
      where: data.where ? data.where : {},
      order: [['createdAt', 'DESC']],
      include: data.include ? data.include : [],
      rejectOnEmpty: data.throwError
        ? new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_FIND_REVIEW,
          )
        : false,
    });
  }

  async findByDocumentId(documentId: string): Promise<OperationalPlanReview> {
    return this.operationalPlanReviewModel.findOne({
      where: {
        documentId,
      },
      include: [
        {
          model: User,
          as: 'requester',
          attributes: ['id', 'firstName', 'lastName'],
        },
      ],
    });
  }

  async deleteByDocumentId(
    documentId: string,
    reviewStage: EOperationalPlanReviewStage,
    transaction?: Transaction,
  ): Promise<void> {
    await this.operationalPlanReviewModel.destroy({
      where: {
        documentId,
        reviewStage,
      },
      transaction,
    });
  }

  async bulkDeleteByDocumentId(
    documentId: string,
    reviewStages?: EOperationalPlanReviewStage[],
    transaction?: Transaction,
  ): Promise<void> {
    await this.operationalPlanReviewModel.destroy({
      where: {
        documentId,
        reviewStage: reviewStages,
      },
      transaction,
    });
  }

  async updateByDocumentId(
    documentId: string,
    reviewStage: EOperationalPlanReviewStage,
    data: Partial<OperationalPlanReview>,
    transaction?: Transaction,
  ): Promise<void> {
    await this.operationalPlanReviewModel.update(data, {
      where: {
        documentId,
        reviewStage,
      },
      transaction,
    });
  }
}
