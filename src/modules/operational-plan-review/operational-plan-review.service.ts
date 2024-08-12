import { Department } from '@common/database/models/department.model';
import { User } from '@common/database/models/user.model';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { ReviewFeedbackService } from '@modules/review-feedback/review-feedback.service';
import { ERole } from '@modules/user-role/enums/role.enum';
import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

@Injectable()
export class OperationalPlanReviewService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly reviewFeedbackService: ReviewFeedbackService,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationalPlanReviewRepository: OperationalPlanReviewRepository,
  ) {}

  async createOpReviewRequest(documentId: string, requesterId: number) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
      );
    }

    const existedReview = await this.operationalPlanReviewRepository.findAll(
      null,
      {
        entityType: document.entityType,
        entityId: document.entityId,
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

    if (document.entityType === EOperationPlanEntityType.DEPARTMENT) {
      await this.operationPlanRepository.update(document._id, {
        status: EOperationPlanStatus.DEPARTMENT_REVIEW,
      } as unknown as OperationPlan);
    }

    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      await this.operationPlanRepository.update(document._id, {
        status: EOperationPlanStatus.DIVISION_REVIEW,
      } as unknown as OperationPlan);
    }

    return this.operationalPlanReviewRepository.create({
      documentId,
      requesterId,
      entityType: document.entityType,
      entityId: document.entityId,
    });
  }

  async approveOpReview(documentId: string, user: User) {
    const transaction = await this.sequelize.transaction();
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
      );
    }

    try {
      const review = await this.operationalPlanReviewRepository.findReview({
        where: {
          documentId,
          status: EOperationalPlanReviewStatus.PENDING,
          isClosed: false,
        },
        include: [Department],
        throwError: true,
        transaction,
      });

      if (review.isFinalReview) {
        const userHasAccess = user.roles.some(
          (el) => el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
        );

        if (!userHasAccess) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_APPROVE,
          );
        }

        await review.update(
          {
            status: EOperationalPlanReviewStatus.APPROVED,
          },
          { transaction },
        );

        await this.operationPlanRepository.update(document._id, {
          status: EOperationPlanStatus.APPROVED,
        } as unknown as OperationPlan);

        await transaction.commit();

        return review;
      }

      if (review.entityType === EOperationPlanEntityType.DEPARTMENT) {
        const userHasAccess = user.roles.some((el) => {
          const fitRole =
            el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT;
          const fitAssignment = el.roleAssignments.some((assigment) => {
            return (
              assigment.entityId === review.entityId &&
              assigment.entityType.toLowerCase() ===
                review.entityType.toLowerCase()
            );
          });

          return fitRole && fitAssignment;
        });

        if (!userHasAccess) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_HEAD_OF_DEPARTMENT_CAN_APPROVE,
          );
        }

        await review.update(
          {
            status: EOperationalPlanReviewStatus.APPROVED,
          },
          { transaction },
        );

        if (!review.department.divisionId) {
          const result = await this.operationalPlanReviewRepository.create(
            {
              documentId: review.documentId,
              requesterId: user.id,
              linkedReviewId: review.id,
              entityType: review.entityType,
              entityId: review.entityId,
              isFinalReview: true,
            },
            transaction,
          );

          await this.operationPlanRepository.update(document._id, {
            status: EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
          } as unknown as OperationPlan);

          await transaction.commit();
          return result;
        }

        const result = await this.operationalPlanReviewRepository.create(
          {
            documentId: review.documentId,
            requesterId: user.id,
            linkedReviewId: review.id,
            entityType: EOperationPlanEntityType.DIVISION,
            entityId: review.department.divisionId,
          },
          transaction,
        );

        await this.operationPlanRepository.update(document._id, {
          status: EOperationPlanStatus.DIVISION_REVIEW,
        } as unknown as OperationPlan);

        await transaction.commit();
        return result;
      }

      if (review.entityType === EOperationPlanEntityType.DIVISION) {
        const userHasAccess = user.roles.some((el) => {
          const fitRole = el.role === ERole.MANAGING_DIRECTOR;
          const fitAssignment = el.roleAssignments.some((assigment) => {
            return (
              assigment.entityId === review.entityId &&
              assigment.entityType.toLowerCase() ===
                review.entityType.toLowerCase()
            );
          });

          return fitRole && fitAssignment;
        });

        if (!userHasAccess) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_MANAGING_DIRECTOR_CAN_APPROVE,
          );
        }

        await review.update(
          {
            status: EOperationalPlanReviewStatus.APPROVED,
          },
          { transaction },
        );

        const result = await this.operationalPlanReviewRepository.create(
          {
            documentId: review.documentId,
            requesterId: user.id,
            linkedReviewId: review.id,
            entityType: review.entityType,
            entityId: review.entityId,
            isFinalReview: true,
          },
          transaction,
        );

        await this.operationPlanRepository.update(document._id, {
          status: EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
        } as unknown as OperationPlan);

        await transaction.commit();
        return result;
      }

      return review;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async rejectOpReview(documentId: string, user: User, feedback?: string) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
      );
    }

    const review = await this.operationalPlanReviewRepository.findReview({
      where: {
        documentId,
        status: EOperationalPlanReviewStatus.PENDING,
        isClosed: false,
      },
      include: [Department],
      throwError: true,
    });

    if (review.isFinalReview) {
      const userHasAccess = user.roles.some(
        (el) => el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT,
      );

      if (!userHasAccess) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_REJECT,
        );
      }
    } else if (review.entityType === EOperationPlanEntityType.DIVISION) {
      const userHasAccess = user.roles.some((el) => {
        const fitAssignment = el.roleAssignments.some((assigment) => {
          return (
            assigment.entityId === review.entityId &&
            assigment.entityType.toLowerCase() ===
              review.entityType.toLowerCase()
          );
        });
        const fitRole = el.role === ERole.MANAGING_DIRECTOR;

        return fitRole && fitAssignment;
      });

      if (!userHasAccess) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_MANAGING_DIRECTOR_CAN_REJECT,
        );
      }
    } else if (review.entityType === EOperationPlanEntityType.DEPARTMENT) {
      const userHasAccess = user.roles.some((el) => {
        const fitAssignment = el.roleAssignments.some((assigment) => {
          return (
            assigment.entityId === review.entityId &&
            assigment.entityType.toLowerCase() ===
              review.entityType.toLowerCase()
          );
        });
        const fitRole = el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT;

        return fitRole && fitAssignment;
      });

      if (!userHasAccess) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_HEAD_OF_DEPARTMENT_CAN_REJECT,
        );
      }
    }

    const transaction = await this.sequelize.transaction();
    try {
      await review.update(
        {
          status: EOperationalPlanReviewStatus.REJECTED,
          isClosed: !review.linkedReviewId,
        },
        { transaction },
      );

      if (!review.linkedReviewId) {
        await this.operationPlanRepository.update(document._id, {
          status: EOperationPlanStatus.DRAFT,
        } as unknown as OperationPlan);

        await transaction.commit();
        return review;
      }

      const linkedReview =
        await this.operationalPlanReviewRepository.findReview({
          where: { id: review.linkedReviewId },
          transaction,
        });

      await linkedReview.update(
        { status: EOperationalPlanReviewStatus.PENDING },
        { transaction },
      );

      switch (linkedReview.entityType) {
        case EOperationPlanEntityType.DEPARTMENT:
          await this.operationPlanRepository.update(document._id, {
            status: EOperationPlanStatus.DEPARTMENT_REVIEW,
          } as unknown as OperationPlan);
          break;
        case EOperationPlanEntityType.DIVISION:
          await this.operationPlanRepository.update(document._id, {
            status: EOperationPlanStatus.DIVISION_REVIEW,
          } as unknown as OperationPlan);
          break;
      }

      if (feedback) {
        await this.reviewFeedbackService.addFeedback(
          review.id,
          feedback,
          transaction,
        );
      }

      await transaction.commit();
      return review;
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async getByOpPlanId(documentId: string) {
    return this.operationalPlanReviewRepository.findByDocumentId(documentId);
  }
}
