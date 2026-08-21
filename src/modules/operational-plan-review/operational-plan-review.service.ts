import { OperationalPlanReview } from '@common/database/models/operational-plan-review.model';
import { RoleAssignment } from '@common/database/models/role-assignment.model';
import { UserRole } from '@common/database/models/user-role.model';
import { User } from '@common/database/models/user.model';
import { OperationPlan } from '@common/database/schemas/operation-plan.schema';
import { EmailTemplateType } from '@common/email/enums/email-template-type.enum';
import { EmailService } from '@common/email/services/email/email.service';
import { TEmailPayload } from '@common/email/types/email-payload.type';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { AppConfigService } from '@modules/app-config/app-config.service';
import { DepartmentRepository } from '@modules/department/department.repository';
import { EOperationPlanStatus } from '@modules/operation-plan/enums/operation-plan-status.enum';
import { OperationPlanRepository } from '@modules/operation-plan/repositories/operation-plan.repository';
import { EOperationalPlanReviewStatus } from '@modules/operational-plan-review/enums/operational-plan-review-status.enum';
import { OperationalPlanReviewRepository } from '@modules/operational-plan-review/operational-plan-review.repository';
import { ReviewFeedbackService } from '@modules/review-feedback/review-feedback.service';
import { ERole } from '@modules/user-role/enums/role.enum';
import { UserRepository } from '@modules/user/user.repository';
import {
  RECALL_PERMISSIONS_CONFIG,
  ERecallPermissionType,
} from '@modules/operational-plan-review/enums/recall-permissions.enum';
import {
  BadRequestException,
  forwardRef,
  HttpException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { OperationPlanService } from '@modules/operation-plan/operation-plan.service';
import { OperationPlanCommentService } from '@modules/operation-plan/operation-plan-comment.service';
import { EPermissionAction } from '@common/enums/permission-action.enum';
import { COMMON_ERROR_VOCABULARY } from '@common/error-vocabularies/common.error.vocabulary';
import { EOperationalPlanReviewStage } from '@modules/operational-plan-review/enums/operational-plan-review-stage.enum';
import { IGetDocumentStatusInput } from '@modules/operational-plan-review/interfaces/get-document-status-input.interface';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { IAddFeedbackParams } from '@modules/review-feedback/interfaces/add-feedback-params.interface';
import { DivisionRepository } from '@modules/division/division.repository';
import { OperationalPlanVersionService } from '@modules/operational-plan-version/operational-plan-version.service';
import { INextStage } from '@modules/operational-plan-review/interfaces/next-stage.interface';
import { OperationPlanValidationService } from '@modules/operation-plan/operation-plan-validation.service';
import { ActivityDuplicateDetectionService } from '@modules/operational-plan-review/services/activity-duplicate-detection.service';
import { IRecallStageConfig } from '@modules/operational-plan-review/interfaces/recall-permissions-interface';
import { AppLogger } from '@modules/app-logger/app-logger.service';
import { SubsidiaryRepository } from '@modules/subsidiary/subsidiary.repository';
import { AuditLogService } from '@modules/audit-log/audit-log.service';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import { AuditActorContextService } from '@modules/audit-log/audit-actor-context.service';

@Injectable()
export class OperationalPlanReviewService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly config: AppConfigService,
    private readonly reviewFeedbackService: ReviewFeedbackService,
    private readonly emailService: EmailService,
    private readonly userRepository: UserRepository,
    private readonly operationPlanRepository: OperationPlanRepository,
    private readonly operationalPlanReviewRepository: OperationalPlanReviewRepository,
    private readonly departmentRepository: DepartmentRepository,
    private readonly divisionRepository: DivisionRepository,
    private readonly subsidiaryRepository: SubsidiaryRepository,
    @Inject(forwardRef(() => OperationPlanService))
    private readonly operationPlanService: OperationPlanService,
    @Inject(forwardRef(() => OperationPlanCommentService))
    private readonly operationPlanCommentService: OperationPlanCommentService,
    private readonly operationalPlanVersionService: OperationalPlanVersionService,
    private readonly operationPlanValidationService: OperationPlanValidationService,
    private readonly activityDuplicateDetectionService: ActivityDuplicateDetectionService,
    private readonly logger: AppLogger,
    @Inject(forwardRef(() => AuditLogService))
    private readonly auditLogService: AuditLogService,
    private readonly auditActorContext: AuditActorContextService,
  ) {}

  private opPlanAuditMetadata(document: OperationPlan) {
    const metadata: Record<string, unknown> = {
      opPlanId: document?._id?.toString?.() ?? '',
    };
    switch (document?.entityType) {
      case EOperationPlanEntityType.DIVISION:
        metadata.divisionId = document.entityId;
        break;
      case EOperationPlanEntityType.DEPARTMENT:
        metadata.departmentId = document.entityId;
        break;
      case EOperationPlanEntityType.SUBSIDIARY:
        metadata.subsidiaryId = document.entityId;
        break;
      default:
        break;
    }
    return metadata;
  }

  /**
   * Picks the audit action for an approval based on the resulting document
   * status so the log matches what the transition actually does:
   * -> Platform Administrator Review = "Send for Administrator Review"
   * -> Cleared (platform admin approval) = "Clear"
   * -> Approved (final executive approval) = "Approve"
   */
  private resolveApproveAuditAction(
    documentStatus: EOperationPlanStatus,
  ): EAuditAction {
    switch (documentStatus) {
      case EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW:
        return EAuditAction.SEND_FOR_PLATFORM_ADMIN_REVIEW;
      case EOperationPlanStatus.CLEARED:
        return EAuditAction.CLEAR;
      case EOperationPlanStatus.APPROVED:
        return EAuditAction.APPROVE;
      default:
        return EAuditAction.APPROVE;
    }
  }

  private async logOpPlanAction(
    actionType: EAuditAction,
    document: OperationPlan,
    user: User,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    const actorCtx = await this.auditActorContext.forUser(user);
    if (!actorCtx || !document) {
      return;
    }
    this.auditLogService.logAction({
      entityType: EAuditEntity.OP_PLAN,
      entityId: document._id?.toString?.() ?? '',
      entityName: document.title ?? '',
      actor: actorCtx.actor,
      ...(actorCtx.actorRoles?.length
        ? { actorRoles: actorCtx.actorRoles }
        : {}),
      metadata: this.opPlanAuditMetadata(document),
      actionType,
      snapshot: {
        opPlanTitle: document.title,
        year: document.year,
        status: document.status,
        entityType: document.entityType,
        entityId: document.entityId,
      },
      extra,
    });
  }

  async createOpReviewRequest(documentId: string, user: User) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
      );
    }

    const existedReview = await this.operationalPlanReviewRepository.findAll(
      null,
      {
        documentId: documentId,
        isClosed: false,
        status: EOperationalPlanReviewStatus.PENDING,
      },
    );
    if (existedReview.length) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ACTIVE_REVIEW_IS_OPENED,
      );
    }

    await this.operationPlanService.discardUnchangedCopiesForUser(
      documentId,
      user.id,
    );

    const copies = await this.operationPlanService.getCopiesByOpId(documentId);
    if (copies.length) {
      const usersIds = copies.map((copy) => copy.createdByUser);
      const users = await this.userRepository.getBaseDataByIds(usersIds);
      throw new BadRequestException({
        users,
        ...OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REQUEST_REVIEW_DOCUMENT_SOMEONE_IS_EDITING,
      });
    }

    const { Department, Division, Subsidiary } =
      await this.operationPlanService.getOpPermissions(
        user,
        EPermissionAction.REQUEST_DOCUMENT_REVIEW,
      );

    // simplified review flow
    const currentYear = new Date().getFullYear();
    let simplifiedReview: boolean = false;
    if (document?.year < currentYear) {
      simplifiedReview = true;
    }
    let status: EOperationPlanStatus;

    if (document.entityType === EOperationPlanEntityType.DEPARTMENT) {
      if (!Department.REQUEST_DOCUMENT_REVIEW.includes(document.entityId)) {
        throw new BadRequestException(COMMON_ERROR_VOCABULARY.FORBIDDEN);
      }

      await this.operationPlanValidationService.validateOperationPlanForReview(
        document,
      );

      status = simplifiedReview
        ? EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW
        : EOperationPlanStatus.DEPARTMENT_REVIEW;

      await this.operationPlanRepository.update(document._id, {
        status,
      } as unknown as OperationPlan);

      if (!simplifiedReview) {
        await this.notifyHeadOfDepartment(
          document.entityId,
          {
            type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review?target_review_status=${
                EOperationPlanStatus.DEPARTMENT_REVIEW
              }`,
            },
          },
          null,
        );
      }
    }

    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      if (!Division.REQUEST_DOCUMENT_REVIEW.includes(document.entityId)) {
        throw new BadRequestException(COMMON_ERROR_VOCABULARY.FORBIDDEN);
      }

      await this.operationPlanValidationService.validateOperationPlanForReview(
        document,
      );

      status = simplifiedReview
        ? EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW
        : EOperationPlanStatus.DIVISION_REVIEW;

      await this.operationPlanRepository.update(document._id, {
        status,
      } as unknown as OperationPlan);

      if (!simplifiedReview) {
        await this.notifyManagingDirector(
          document.entityId,
          {
            type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review?target_review_status=${
                EOperationPlanStatus.DIVISION_REVIEW
              }`,
            },
          },
          null,
        );
      }
    }

    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      if (!Subsidiary.REQUEST_DOCUMENT_REVIEW.includes(document.entityId)) {
        throw new BadRequestException(COMMON_ERROR_VOCABULARY.FORBIDDEN);
      }

      await this.operationPlanValidationService.validateOperationPlanForReview(
        document,
      );

      status = simplifiedReview
        ? EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW
        : EOperationPlanStatus.SUBSIDIARY_REVIEW;

      await this.operationPlanRepository.update(document._id, {
        status,
      } as unknown as OperationPlan);

      if (!simplifiedReview) {
        await this.notifySubsidiaryCeo(
          document.entityId,
          {
            type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review?target_review_status=${
                EOperationPlanStatus.SUBSIDIARY_REVIEW
              }`,
            },
          },
          null,
        );
      }
    }

    const reviewStage =
      status === EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW
        ? EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW
        : document.entityType === EOperationPlanEntityType.DEPARTMENT
          ? EOperationalPlanReviewStage.DEPARTMENT_REVIEW
          : document.entityType === EOperationPlanEntityType.DIVISION
            ? EOperationalPlanReviewStage.DIVISION_REVIEW
            : EOperationalPlanReviewStage.SUBSIDIARY_REVIEW;

    const createdReviewEntity =
      await this.operationalPlanReviewRepository.create({
        documentId,
        reviewStage,
        requesterId: user.id,
        status: EOperationalPlanReviewStatus.PENDING,
      });

    const auditAction =
      reviewStage === EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW
        ? EAuditAction.SEND_FOR_PLATFORM_ADMIN_REVIEW
        : EAuditAction.SEND_FOR_REVIEW;
    await this.logOpPlanAction(auditAction, document, user, {
      reviewStage,
      previousStatus: document.status,
      newStatus: status,
    });

    return createdReviewEntity;
  }

  async approveOpReview(documentId: string, user: User) {
    const transaction = await this.sequelize.transaction();
    let generatePdf = false;

    try {
      const document = await this.operationPlanRepository.findOne(documentId);
      if (!document) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
        );
      }
      const review = await this.operationalPlanReviewRepository.findReview({
        where: {
          documentId,
          status: {
            [Op.in]: [
              EOperationalPlanReviewStatus.PENDING,
              EOperationalPlanReviewStatus.ALTERED,
            ],
          },
          isClosed: false,
        },
        throwError: true,
        transaction,
      });

      // check if OP has unresolved duplicates (do not check for SOPs)
      if (
        review?.reviewStage ===
          EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW &&
        document.entityType !== EOperationPlanEntityType.SUBSIDIARY
      ) {
        const duplicates =
          await this.activityDuplicateDetectionService.fetchDuplicateGroups(
            documentId,
          );
        const unresolvedDuplicates = duplicates.map((d) => d.isResolved);
        if (unresolvedDuplicates.includes(false)) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.UNRESOLVED_DUPLICATES_EXIST,
          );
        }
      }

      await this.checkIfUserCanApproveRejectOp(review, user, 'approve');

      await this.operationPlanValidationService.validateOperationPlanForReview(
        document,
      );

      if (
        review?.reviewStage ===
        EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW
      ) {
        const hasUnresolved =
          await this.operationPlanCommentService.hasUnresolvedComments(
            document._id.toString(),
          );
        if (hasUnresolved) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.UNRESOLVED_COMMENTS_EXIST,
          );
        }
      }

      await review.update(
        {
          reviewerId: user.id,
          status: EOperationalPlanReviewStatus.APPROVED,
        },
        { transaction },
      );
      await this.setApprovedBy(review, document, true, transaction);

      const nextStage = await this.getNextReviewStage(review);
      const documentStatus = await this.getNextDocumentStatus(nextStage);

      if (
        review?.reviewStage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW
      ) {
        const approvalDate = new Date();
        await this.operationPlanRepository.update(document._id, {
          approvalDates: {
            initial: document.approvalDates?.initial ?? approvalDate,
            mostRecent: approvalDate,
          },
        } as unknown as OperationPlan);
        generatePdf = true;
      }

      await this.createVersionIfNeeded(nextStage, document, user);

      if (
        !nextStage.isFinalReview &&
        nextStage.stage !== EOperationalPlanReviewStage.EXECUTIVE_REVIEW
      ) {
        await this.operationalPlanReviewRepository.create(
          {
            requesterId: user.id,
            previousReviewId: review.id,
            reviewStage: nextStage.stage,
            documentId: review.documentId,
          },
          transaction,
        );
      }

      await this.operationPlanRepository.update(document._id, {
        status: documentStatus,
      } as unknown as OperationPlan);

      await this.sendApproveNotification(review, document, user, transaction);
      await transaction.commit();

      const auditAction = this.resolveApproveAuditAction(documentStatus);
      await this.logOpPlanAction(auditAction, document, user, {
        reviewStage: review.reviewStage,
        previousStatus: document.status,
        newStatus: documentStatus,
      });

      if (generatePdf) {
        try {
          await this.operationPlanService.saveOpPdf(
            document._id.toString(),
            user['token'],
          );
        } catch (e) {
          this.logger.error('OP_FAILED_GENERATE_PDF_ON_APPROVAL', e);
        }
      }
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async rejectOpReview(documentId: string, user: User, feedback?: string) {
    const transaction = await this.sequelize.transaction();
    try {
      const document = await this.operationPlanRepository.findOne(documentId);
      if (!document) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
        );
      }
      const review = await this.resolveReviewToReject(
        documentId,
        document,
        user,
        transaction,
      );

      await this.checkIfUserCanApproveRejectOp(review, user, 'reject');

      await review.update(
        {
          status: EOperationalPlanReviewStatus.REJECTED,
          isClosed: !review.previousReviewId,
          reviewerId: user.id,
        },
        { transaction },
      );

      if (feedback) {
        await this.addFeedback(
          {
            transaction,
            content: feedback,
            reviewId: review.id,
            userId: user.id,
          },
          document,
          review,
        );
      }

      const documentStatus = await this.getPreviousDocumentStatus(document);
      const currentYear = new Date().getFullYear();
      const simplifiedReview = document?.year < currentYear;

      if (simplifiedReview && documentStatus === EOperationPlanStatus.DRAFT) {
        // Previous-year (simplified) reject lands in DRAFT in one step
        // regardless of current stage. The chain is `PA -> EXEC` at most, so
        // the existing EXEC walk-back of two review rows would crash on a null
        // `linkedReview.previousReviewId`. Just clear approvedByUser; the
        // document status update below sets DRAFT.
        await this.operationPlanRepository.update(document._id, {
          approvedByUser: null,
        } as unknown as OperationPlan);
      } else if (review.previousReviewId) {
        const linkedReview =
          await this.operationalPlanReviewRepository.findReview({
            where: { id: review.previousReviewId },
            transaction,
          });

        if (
          review.reviewStage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW
        ) {
          const reviewBeforeLinkedReview =
            await this.operationalPlanReviewRepository.findReview({
              where: { id: linkedReview.previousReviewId },
              transaction,
            });
          await this.setApprovedBy(
            reviewBeforeLinkedReview,
            document,
            true,
            transaction,
          );

          await reviewBeforeLinkedReview.update(
            { status: EOperationalPlanReviewStatus.PENDING },
            { transaction },
          );
        } else {
          await linkedReview.update(
            { status: EOperationalPlanReviewStatus.PENDING },
            { transaction },
          );
          await this.setApprovedBy(linkedReview, document, true, transaction);
        }
      } else {
        await this.operationPlanRepository.update(document._id, {
          approvedByUser: null,
        } as unknown as OperationPlan);
      }

      await this.operationPlanRepository.update(document._id, {
        status: documentStatus,
      } as unknown as OperationPlan);

      // Suppress reject notification when a previous-year plan exits the
      // simplified review flow back to DRAFT. The HODs/MDs/CEOs/PA roles that
      // sendRejectNotification targets are not in the simplified review chain,
      // so emailing them would be misleading. Mirrors the original PA->DRAFT
      // skip; expanded here to cover EXEC/DIV/DEPT/SUB->DRAFT for prior years.
      const skipNotification =
        documentStatus === EOperationPlanStatus.DRAFT && simplifiedReview;

      if (!skipNotification) {
        try {
          await this.sendRejectNotification(
            review,
            document,
            feedback,
            user,
            transaction,
          );
        } catch (err) {
          this.logger.error('Error sending email:', err);
        }
      }

      await transaction.commit();

      await this.logOpPlanAction(EAuditAction.REJECT, document, user, {
        reviewStage: review.reviewStage,
        previousStatus: document.status,
        newStatus: documentStatus,
        feedback,
      });
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  /**
   * The open review row a reject acts on — normally the latest PENDING/ALTERED
   * one that is not closed.
   *
   * A plan whose status names a review stage but has no open row left is stuck
   * (AOP-6974): the reviewer can neither approve nor reject it, and it can never
   * return to Draft to be re-submitted either, so the plan is dead in the water.
   * Recreate the row the status implies instead of refusing, so the reject can
   * run its normal course and the feedback still has a review to hang on. The
   * recreated row has no `previousReviewId` — the history that would have named
   * it is gone — so the walk-back lands the plan on the status
   * `getPreviousDocumentStatus` derives from the org structure, exactly as a
   * first-stage reject does. Mirrors the self-heal `recallDocument` already
   * performs for the same class of orphaned state.
   */
  private async resolveReviewToReject(
    documentId: string,
    document: OperationPlan,
    user: User,
    transaction: Transaction,
  ): Promise<OperationalPlanReview> {
    const openReview = await this.operationalPlanReviewRepository.findReview({
      where: {
        documentId,
        status: {
          [Op.in]: [
            EOperationalPlanReviewStatus.PENDING,
            EOperationalPlanReviewStatus.ALTERED,
          ],
        },
        isClosed: false,
      },
      transaction,
    });
    if (openReview) {
      return openReview;
    }

    const reviewStage = this.reviewStageForDocumentStatus(document.status);
    if (!reviewStage) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_FIND_REVIEW,
      );
    }

    this.logger.warn('OP_REJECT_ORPHANED_REVIEW_RECREATED', {
      documentId,
      documentStatus: document.status,
      reviewStage,
    });

    return this.operationalPlanReviewRepository.create(
      {
        documentId,
        reviewStage,
        requesterId: user.id,
        status: EOperationalPlanReviewStatus.PENDING,
      },
      transaction,
    );
  }

  /** The review stage a document status implies, or null outside review. */
  private reviewStageForDocumentStatus(
    status: EOperationPlanStatus,
  ): EOperationalPlanReviewStage | null {
    switch (status) {
      case EOperationPlanStatus.DEPARTMENT_REVIEW:
        return EOperationalPlanReviewStage.DEPARTMENT_REVIEW;
      case EOperationPlanStatus.DIVISION_REVIEW:
        return EOperationalPlanReviewStage.DIVISION_REVIEW;
      case EOperationPlanStatus.SUBSIDIARY_REVIEW:
        return EOperationalPlanReviewStage.SUBSIDIARY_REVIEW;
      case EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW:
        return EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW;
      case EOperationPlanStatus.EXECUTIVE_REVIEW:
        return EOperationalPlanReviewStage.EXECUTIVE_REVIEW;
      default:
        return null;
    }
  }

  async requestExecutiveReview(documentId: string, user: User) {
    const transaction = await this.sequelize.transaction();
    try {
      const document = await this.operationPlanRepository.findOne(documentId);
      if (!document) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
        );
      }

      await this.checkIfUserCanRequestExecutiveReview(document, user);
      const review = await this.operationalPlanReviewRepository.findReview({
        where: {
          documentId,
          isClosed: false,
          status: EOperationalPlanReviewStatus.APPROVED,
          reviewStage:
            EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
        },
        throwError: true,
        transaction,
      });

      await this.operationalPlanReviewRepository.create(
        {
          requesterId: user.id,
          previousReviewId: review.id,
          documentId: review.documentId,
          reviewStage: EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
        },
        transaction,
      );

      await this.operationPlanRepository.update(document._id, {
        status: EOperationPlanStatus.EXECUTIVE_REVIEW,
      } as unknown as OperationPlan);

      const emails = await this.getExecutiveAndAssistants(document);
      try {
        await this.emailService.sendEmail(emails, {
          type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
          },
        });
      } catch (err) {
        this.logger.error('Error sending email:', err);
      }

      await transaction.commit();

      await this.logOpPlanAction(
        EAuditAction.SEND_FOR_EXECUTIVE_REVIEW,
        document,
        user,
        {
          previousStatus: document.status,
          newStatus: EOperationPlanStatus.EXECUTIVE_REVIEW,
        },
      );
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async reopenDocument(documentId: string, user: User) {
    const document = await this.operationPlanRepository.findOne(documentId);
    if (!document) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
      );
    }

    if (document.status !== EOperationPlanStatus.APPROVED) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_OP,
      );
    }

    // AOP-6910 AC 10.a.iii.1 — an archived entity's approved plan is history:
    // reopening it would put a frozen entity back into an editable state.
    if (
      await this.operationPlanService.belongsToArchivedEntity(
        document.entityType,
        document.entityId,
      )
    ) {
      throw new BadRequestException(
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP,
      );
    }

    await this.operationPlanRepository.update(document._id, {
      status: EOperationPlanStatus.DRAFT,
    } as unknown as OperationPlan);

    await this.sendReopenNotification(document, user);
    try {
      await this.operationPlanService.saveOpPdf(
        document._id.toString(),
        user['token'],
      );
    } catch (e) {
      this.logger.error('OP_FAILED_GENERATE_PDF_ON_REOPEN', e);
    }

    await this.logOpPlanAction(EAuditAction.REOPEN, document, user, {
      previousStatus: EOperationPlanStatus.APPROVED,
      newStatus: EOperationPlanStatus.DRAFT,
    });
  }

  async checkIfUserCanApproveRejectOp(
    review: OperationalPlanReview,
    user: User,
    action: 'approve' | 'reject',
  ) {
    const document = await this.operationPlanRepository.findOne(
      review.documentId,
    );
    // Every untouched copy goes, not just the reviewer's own (AOP-6974): an
    // open-but-unchanged copy someone left behind is not editing, and only its
    // owner could ever clear it, which left the plan stuck in review.
    await this.operationPlanService.discardAllUnchangedCopies(
      review.documentId,
    );

    const copies = await this.operationPlanService.getCopiesByOpId(
      review.documentId,
    );
    if (copies.length) {
      const usersIds = copies.map((copy) => copy.createdByUser);
      const users = await this.userRepository.getBaseDataByIds(usersIds);
      throw new BadRequestException({
        users,
        ...OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_APPROVE_REJECT_DOCUMENT_SOMEONE_IS_EDITING,
      });
    }
    const { divisionId, departmentId, subsidiaryId, clusterId } =
      await this.getOrgStructure(document);

    switch (review.reviewStage) {
      case EOperationalPlanReviewStage.DEPARTMENT_REVIEW:
        const userHasAccessToDepartment = user.roles.some((el) => {
          const fitRole =
            el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT;
          const fitAssignment = el.roleAssignments.some((assigment) => {
            return (
              assigment.entityId === departmentId &&
              assigment.entityType === EUserAssignment.DEPARTMENT
            );
          });

          return fitRole && fitAssignment;
        });

        if (!userHasAccessToDepartment) {
          if (action === 'approve') {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_HEAD_OF_DEPARTMENT_CAN_APPROVE,
            );
          } else {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_HEAD_OF_DEPARTMENT_CAN_REJECT,
            );
          }
        }

        break;
      case EOperationalPlanReviewStage.DIVISION_REVIEW:
        const userHasAccessToDivision = user.roles.some((el) => {
          const fitRole = el.role === ERole.MANAGING_DIRECTOR;
          const fitAssignment = el.roleAssignments.some((assigment) => {
            return (
              assigment.entityId === divisionId &&
              assigment.entityType === EUserAssignment.DIVISION
            );
          });

          return fitRole && fitAssignment;
        });

        if (!userHasAccessToDivision) {
          if (action === 'approve') {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_MANAGING_DIRECTOR_CAN_APPROVE,
            );
          } else {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_MANAGING_DIRECTOR_CAN_REJECT,
            );
          }
        }

        break;
      case EOperationalPlanReviewStage.SUBSIDIARY_REVIEW:
        const userHasAccessToSubsidiary = user.roles.some((el) => {
          const fitRole = el.role === ERole.SUBSIDIARY_CEO;
          const fitAssignment = el.roleAssignments.some((assigment) => {
            return (
              assigment.entityId === subsidiaryId &&
              assigment.entityType === EUserAssignment.SUBSIDIARY
            );
          });

          return fitRole && fitAssignment;
        });

        if (!userHasAccessToSubsidiary) {
          if (action === 'approve') {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_CEO_CAN_APPROVE,
            );
          } else {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_CEO_CAN_REJECT,
            );
          }
        }

        break;
      case EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW:
        const userIsPlatformAdmin = user.roles.some(
          (el) => el.role === ERole.PLATFORM_ADMINISTRATOR,
        );

        if (!userIsPlatformAdmin) {
          if (action === 'approve') {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_APPROVE,
            );
          } else {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_REJECT,
            );
          }
        }

        break;
      case EOperationalPlanReviewStage.EXECUTIVE_REVIEW: {
        const userIsPlatformAdmin = user.roles.some(
          (el) => el.role === ERole.PLATFORM_ADMINISTRATOR,
        );
        if (userIsPlatformAdmin) {
          break;
        }

        const userIsExecutiveOrDelegated = user.roles.some(
          (el) =>
            el.role === ERole.EXECUTIVE ||
            el.role === ERole.DELEGATED_AUTHORITY,
        );
        if (!userIsExecutiveOrDelegated) {
          if (action === 'approve') {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_EXECUTIVE_CAN_APPROVE,
            );
          } else {
            throw new BadRequestException(
              OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_EXECUTIVE_CAN_REJECT,
            );
          }
        }

        const userHasAccessToCluster = user.roles.some(
          (userRole) =>
            (userRole.role === ERole.EXECUTIVE ||
              userRole.role === ERole.DELEGATED_AUTHORITY) &&
            userRole.roleAssignments.some(
              (assignment) =>
                assignment.entityType === EUserAssignment.CLUSTER &&
                assignment.entityId === clusterId,
            ),
        );

        if (!userHasAccessToCluster) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.EXECUTIVE_CAN_APPROVE_REJECT_ONLY_REPORTING_TO_CLUSTER,
          );
        }

        break;
      }
    }
  }

  async checkIfUserCanRecallOp(review: OperationalPlanReview, user: User) {
    const document = await this.operationPlanRepository.findOne(
      review.documentId,
    );
    const { divisionId, departmentId, subsidiaryId } =
      await this.getOrgStructure(document);

    const stageConfig = RECALL_PERMISSIONS_CONFIG[review.reviewStage];
    if (!stageConfig) {
      return false;
    }

    if (
      review.reviewStage ===
      EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW
    ) {
      return this.checkPlatformAdminRecallPermissions(user, document, {
        departmentId,
        divisionId,
        subsidiaryId,
      });
    }

    return this.checkRecallPermissions(
      user,
      stageConfig,
      {
        departmentId,
        divisionId,
        subsidiaryId,
      },
      review.requesterId,
    );
  }

  private checkPlatformAdminRecallPermissions(
    user: User,
    document: OperationPlan,
    entityIds: {
      departmentId: number;
      divisionId: number;
      subsidiaryId: number;
    },
  ): boolean {
    // 3.1 For Department OP plans NOT under Division → back to Department Review
    // Who can recall: HOD
    if (
      document.entityType === EOperationPlanEntityType.DEPARTMENT &&
      !entityIds.divisionId
    ) {
      return this.hasRoleWithAssignment(
        user,
        [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT],
        entityIds.departmentId,
        EUserAssignment.DEPARTMENT,
      );
    }

    // 3.2 For Department OP plans under Division → back to Division Review
    // Who can recall: MD
    if (
      document.entityType === EOperationPlanEntityType.DEPARTMENT &&
      entityIds.divisionId
    ) {
      return this.hasRoleWithAssignment(
        user,
        [ERole.MANAGING_DIRECTOR],
        entityIds.divisionId,
        EUserAssignment.DIVISION,
      );
    }

    // 3.3 For Division OP plans → back to Division Review
    // Who can recall: MD
    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      return this.hasRoleWithAssignment(
        user,
        [ERole.MANAGING_DIRECTOR],
        entityIds.divisionId,
        EUserAssignment.DIVISION,
      );
    }

    // 3.4 For Subsidiary OP plans → back to Subsidiary Review
    // Who can recall: CEO
    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      return this.hasRoleWithAssignment(
        user,
        [ERole.SUBSIDIARY_CEO],
        entityIds.subsidiaryId,
        EUserAssignment.SUBSIDIARY,
      );
    }

    return false;
  }

  private checkRecallPermissions(
    user: User,
    stageConfig: IRecallStageConfig,
    entityIds: {
      departmentId: number;
      divisionId: number;
      subsidiaryId: number;
    },
    requesterId?: number,
  ): boolean {
    const isRequester = requesterId === undefined || user.id === requesterId;

    // Non-requesters may only recall via a platform-admin override.
    const filterRoles = (roles: ERole[]) =>
      isRequester
        ? roles
        : roles.filter((r) => r === ERole.PLATFORM_ADMINISTRATOR);

    // Check global roles first (no entity assignment needed)
    if (stageConfig[ERecallPermissionType.GLOBAL_ROLES]) {
      const globalConfig = stageConfig[ERecallPermissionType.GLOBAL_ROLES];
      if (this.hasRole(user, filterRoles(globalConfig.roles))) {
        return true;
      }
    }

    if (stageConfig[ERecallPermissionType.DEPARTMENT_ROLES]) {
      const deptConfig = stageConfig[ERecallPermissionType.DEPARTMENT_ROLES];
      if (
        this.hasRoleWithAssignment(
          user,
          filterRoles(deptConfig.roles),
          entityIds.departmentId,
          EUserAssignment.DEPARTMENT,
        )
      ) {
        return true;
      }
    }

    if (stageConfig[ERecallPermissionType.DIVISION_ROLES]) {
      const divConfig = stageConfig[ERecallPermissionType.DIVISION_ROLES];
      if (
        this.hasRoleWithAssignment(
          user,
          filterRoles(divConfig.roles),
          entityIds.divisionId,
          EUserAssignment.DIVISION,
        )
      ) {
        return true;
      }
    }

    if (stageConfig[ERecallPermissionType.SUBSIDIARY_ROLES]) {
      const subConfig = stageConfig[ERecallPermissionType.SUBSIDIARY_ROLES];
      if (
        this.hasRoleWithAssignment(
          user,
          filterRoles(subConfig.roles),
          entityIds.subsidiaryId,
          EUserAssignment.SUBSIDIARY,
        )
      ) {
        return true;
      }
    }

    return false;
  }

  private hasRole(user: User, roles: ERole[]): boolean {
    return user.roles.some((role) => roles.includes(role.role));
  }

  private hasRoleWithAssignment(
    user: User,
    roles: ERole[],
    entityId: number,
    entityType: EUserAssignment,
  ): boolean {
    return user.roles.some(
      (role) =>
        roles.includes(role.role) &&
        role.roleAssignments.some(
          (assignment) =>
            assignment.entityId === entityId &&
            assignment.entityType === entityType,
        ),
    );
  }

  async checkIfUserCanRequestExecutiveReview(
    document: OperationPlan,
    user: User,
  ) {
    const isPlatformAdmin = user.roles.some(
      (el) => el.role === ERole.PLATFORM_ADMINISTRATOR,
    );
    if (isPlatformAdmin) return;

    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      const { Subsidiary } = await this.operationPlanService.getOpPermissions(
        user,
        EPermissionAction.REQUEST_EXECUTIVE_REVIEW,
      );
      if (!Subsidiary.REQUEST_EXECUTIVE_REVIEW.includes(document.entityId)) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.USER_CANNOT_REQUEST_EXECUTIVE_REVIEW,
        );
      }
      return;
    }

    let divisionId: number;
    let departmentId: number;

    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      divisionId = document.entityId;
    } else {
      departmentId = document.entityId;
      const department = await this.departmentRepository.findOne(
        document.entityId,
      );
      divisionId = department.divisionId;
    }

    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      const userHasAccessToDivision = user.roles.some((el) => {
        const fitRole =
          el.role === ERole.MANAGING_DIRECTOR ||
          ERole.DIVISION_ADMINISTRATOR ||
          ERole.PERSONAL_ASSISTANT;
        const fitAssignment = el.roleAssignments.some((assigment) => {
          return (
            assigment.entityId === divisionId &&
            assigment.entityType === EUserAssignment.DIVISION
          );
        });

        return fitRole && fitAssignment;
      });

      if (!userHasAccessToDivision) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.USER_CANNOT_REQUEST_EXECUTIVE_REVIEW,
        );
      }
    } else {
      const userHasAccessToDivision = user.roles.some((el) => {
        const fitRole =
          el.role === ERole.MANAGING_DIRECTOR ||
          ERole.PERSONAL_ASSISTANT ||
          ERole.DIVISION_ADMINISTRATOR;
        const fitAssignment = el.roleAssignments.some((assigment) => {
          return (
            assigment.entityId === divisionId &&
            assigment.entityType === EUserAssignment.DIVISION
          );
        });

        return fitRole && fitAssignment;
      });
      if (userHasAccessToDivision) return;

      const userHasAccessToDepartment = user.roles.some((el) => {
        const fitRole =
          el.role === ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT ||
          ERole.DEPARTMENT_ADMINISTRATOR ||
          ERole.PERSONAL_ASSISTANT;
        const fitAssignment = el.roleAssignments.some((assigment) => {
          return (
            assigment.entityId === departmentId &&
            assigment.entityType === EUserAssignment.DEPARTMENT
          );
        });

        return fitRole && fitAssignment;
      });

      if (!userHasAccessToDepartment) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.USER_CANNOT_REQUEST_EXECUTIVE_REVIEW,
        );
      }
    }
  }

  async getNextReviewStage(review: OperationalPlanReview): Promise<INextStage> {
    const document = await this.operationPlanRepository.findOne(
      review.documentId,
    );

    switch (review.reviewStage) {
      case EOperationalPlanReviewStage.DEPARTMENT_REVIEW:
        const department = await this.departmentRepository.findOne(
          document.entityId,
        );

        if (department.divisionId) {
          return {
            stage: EOperationalPlanReviewStage.DIVISION_REVIEW,
            isFinalReview: false,
          };
        }

        return {
          stage: EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
          isFinalReview: false,
        };
      case EOperationalPlanReviewStage.DIVISION_REVIEW:
        return {
          stage: EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
          isFinalReview: false,
        };
      case EOperationalPlanReviewStage.SUBSIDIARY_REVIEW:
        return {
          stage: EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW,
          isFinalReview: false,
        };
      case EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW:
        return {
          stage: EOperationalPlanReviewStage.EXECUTIVE_REVIEW,
          isFinalReview: false,
        };
      case EOperationalPlanReviewStage.EXECUTIVE_REVIEW:
        return {
          stage: null,
          isFinalReview: true,
        };
    }
  }

  async getNextDocumentStatus(data: IGetDocumentStatusInput) {
    if (data.isFinalReview) {
      return EOperationPlanStatus.APPROVED;
    }

    switch (data.stage) {
      case EOperationalPlanReviewStage.DEPARTMENT_REVIEW:
        return EOperationPlanStatus.DEPARTMENT_REVIEW;
      case EOperationalPlanReviewStage.DIVISION_REVIEW:
        return EOperationPlanStatus.DIVISION_REVIEW;
      case EOperationalPlanReviewStage.SUBSIDIARY_REVIEW:
        return EOperationPlanStatus.SUBSIDIARY_REVIEW;
      case EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW:
        return EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW;
      case EOperationalPlanReviewStage.EXECUTIVE_REVIEW:
        return EOperationPlanStatus.CLEARED;
    }
  }

  async getPreviousDocumentStatus(document: OperationPlan) {
    const { divisionId, departmentId, subsidiaryId } =
      await this.getOrgStructure(document);

    // Previous-year plans use the simplified review flow (Draft -> PA -> Cleared
    // -> Executive review). Reject from any review stage must land in Draft in a
    // single step, regardless of org structure. Walking back through stages the
    // plan never visited is also what caused the EXECUTIVE_REVIEW reject 500
    // (null `reviewBeforeLinkedReview`).
    const currentYear = new Date().getFullYear();
    const simplifiedReview = document?.year < currentYear;
    if (
      simplifiedReview &&
      [
        EOperationPlanStatus.EXECUTIVE_REVIEW,
        EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
        EOperationPlanStatus.DIVISION_REVIEW,
        EOperationPlanStatus.DEPARTMENT_REVIEW,
        EOperationPlanStatus.SUBSIDIARY_REVIEW,
      ].includes(document.status)
    ) {
      return EOperationPlanStatus.DRAFT;
    }

    switch (document.status) {
      case EOperationPlanStatus.EXECUTIVE_REVIEW:
        if (divisionId) {
          return EOperationPlanStatus.DIVISION_REVIEW;
        } else if (departmentId) {
          return EOperationPlanStatus.DEPARTMENT_REVIEW;
        } else if (subsidiaryId) {
          return EOperationPlanStatus.SUBSIDIARY_REVIEW;
        }
        // No org level to walk back to. Breaking out returned `undefined`, and
        // the caller wrote that straight onto the plan's `status` — a corrupted
        // document instead of a failed request (AOP-6974).
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.REJECT_NOT_AVAILABLE,
        );
      case EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW:
        if (divisionId) {
          return EOperationPlanStatus.DIVISION_REVIEW;
        } else if (departmentId) {
          return EOperationPlanStatus.DEPARTMENT_REVIEW;
        } else if (subsidiaryId) {
          return EOperationPlanStatus.SUBSIDIARY_REVIEW;
        }
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.REJECT_NOT_AVAILABLE,
        );
      case EOperationPlanStatus.DIVISION_REVIEW:
        if (departmentId) {
          return EOperationPlanStatus.DEPARTMENT_REVIEW;
        }
        return EOperationPlanStatus.DRAFT;
      case EOperationPlanStatus.DEPARTMENT_REVIEW:
        return EOperationPlanStatus.DRAFT;
      case EOperationPlanStatus.SUBSIDIARY_REVIEW:
        return EOperationPlanStatus.DRAFT;
      default:
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.REJECT_NOT_AVAILABLE,
        );
    }
  }

  async getOrgStructure(document: OperationPlan) {
    let departmentId: number;
    let divisionId: number;
    let clusterId: number;
    let subsidiaryId: number;

    if (document.entityType === EOperationPlanEntityType.DEPARTMENT) {
      departmentId = document.entityId;
      const department = await this.departmentRepository.findOne(
        document.entityId,
      );
      divisionId = department.divisionId;
      clusterId = department.clusterId;
    }

    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      const division = await this.divisionRepository.findOne(document.entityId);
      divisionId = document.entityId;
      clusterId = division.clusterId;
    }

    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      const subsidiary = await this.subsidiaryRepository.findOne(
        document.entityId,
      );
      subsidiaryId = document.entityId;
      clusterId = subsidiary.clusterId;
    }

    return {
      clusterId,
      divisionId,
      departmentId,
      subsidiaryId,
    };
  }

  async addFeedback(
    data: Omit<IAddFeedbackParams, 'leftBy'>,
    document: OperationPlan,
    review: OperationalPlanReview,
  ) {
    const { clusterId } = await this.getOrgStructure(document);
    const user = await this.userRepository.findOne(
      data.userId,
      data.transaction,
      [
        {
          model: UserRole,
          include: [{ model: RoleAssignment }],
        },
      ],
    );
    let leftBy: string;

    if (review.reviewStage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW) {
      const isExecutive = user.roles.some(
        (userRole) =>
          userRole.role === ERole.EXECUTIVE &&
          userRole.roleAssignments.some(
            (assignment) =>
              assignment.roleId === userRole.id &&
              assignment.entityId === clusterId &&
              assignment.entityType === EUserAssignment.CLUSTER,
          ),
      );

      if (isExecutive) {
        leftBy = `by ${user.firstName} ${user.lastName}`;
      } else {
        const executive = await this.userRepository.getExecutive(
          clusterId,
          data.transaction,
        );
        if (executive) {
          leftBy = `by ${user.firstName} ${user.lastName} for ${executive.firstName} ${executive.lastName}`;
        } else {
          leftBy = `by ${user.firstName} ${user.lastName}`;
        }
      }
    } else {
      leftBy = `by ${user.firstName} ${user.lastName}`;
    }

    const params = { leftBy, ...data };
    await this.reviewFeedbackService.addFeedback(params);
  }

  private async setApprovedBy(
    review: OperationalPlanReview,
    document: OperationPlan,
    set = true,
    transaction: Transaction,
  ) {
    const user = await this.userRepository.findOne(
      review.reviewerId,
      transaction,
      [
        {
          model: UserRole,
          required: true,
          include: [{ model: RoleAssignment, required: true }],
        },
      ],
    );
    if (review.reviewStage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW) {
      const { clusterId } = await this.getOrgStructure(document);
      const isExecutive = user.roles.some(
        (userRole) =>
          userRole.role === ERole.EXECUTIVE &&
          userRole.roleAssignments.some(
            (assignment) =>
              assignment.roleId === userRole.id &&
              assignment.entityId === clusterId &&
              assignment.entityType === EUserAssignment.CLUSTER,
          ),
      );

      if (!isExecutive) {
        const executive = await this.userRepository.getExecutive(clusterId);
        if (set) {
          await this.operationPlanRepository.update(
            document._id as unknown as string,
            {
              approvedByUser: {
                id: user.id,
                firstName: user.firstName,
                lastName: user.lastName,
                approvedFor: executive
                  ? {
                      id: executive.id ?? null,
                      firstName: executive.firstName ?? null,
                      lastName: executive.lastName ?? null,
                    }
                  : null,
              },
            } as unknown as OperationPlan,
          );
        }

        return {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          approvedFor: {
            id: executive ? executive.id : null,
            firstName: executive ? executive.firstName : null,
            lastName: executive ? executive.lastName : null,
          },
        };
      }
    }

    if (set) {
      await this.operationPlanRepository.update(
        document._id as unknown as string,
        {
          approvedByUser: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
          },
        } as unknown as OperationPlan,
      );
    }
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }

  private async createVersionIfNeeded(
    nextStage: INextStage,
    document: OperationPlan,
    user: User,
  ) {
    if (
      nextStage.stage ===
      EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW
    ) {
      return this.operationalPlanVersionService.createNewVersion(
        document,
        user,
      );
    }

    if (nextStage.stage === EOperationalPlanReviewStage.EXECUTIVE_REVIEW) {
      const lastEditUser = document.changedByUser
        ? await this.userRepository.getUserWithAssignedRoles(
            document.changedByUser,
          )
        : null;

      if (lastEditUser?.length) {
        const isPlatformAdmin = lastEditUser[0].roles.some(
          (userRole) => userRole.role === ERole.PLATFORM_ADMINISTRATOR,
        );
        if (isPlatformAdmin) {
          return this.operationalPlanVersionService.createNewVersion(
            document,
            user,
          );
        }
      }
    }
  }

  private async getTopManagersByDocument(document: OperationPlan) {
    let headsOfDepartment: User[] = [];
    let managingDirectors: User[] = [];
    let subsidiaryCeos: User[] = [];

    if (document.entityType === EOperationPlanEntityType.DEPARTMENT) {
      const department = await this.departmentRepository.findOne(
        document.entityId,
      );
      headsOfDepartment = await this.userRepository.findAll(null, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId: document.entityId },
            },
          ],
        },
      ]);

      if (department.divisionId) {
        managingDirectors = await this.userRepository.findAll(null, {}, [
          {
            model: UserRole,
            required: true,
            where: { role: ERole.MANAGING_DIRECTOR },
            include: [
              {
                model: RoleAssignment,
                required: true,
                where: { entityId: department.divisionId },
              },
            ],
          },
        ]);
      }
    } else if (document.entityType === EOperationPlanEntityType.DIVISION) {
      managingDirectors = await this.userRepository.findAll(null, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.MANAGING_DIRECTOR },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId: document.entityId },
            },
          ],
        },
      ]);
    } else if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      subsidiaryCeos = await this.userRepository.findAll(null, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.SUBSIDIARY_CEO },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId: document.entityId },
            },
          ],
        },
      ]);
    }

    return {
      managingDirectors,
      headsOfDepartment,
      subsidiaryCeos,
    };
  }

  private async getExecutiveAndAssistants(document: OperationPlan) {
    const organization = await this.getOrgStructure(document);

    const executives = await this.userRepository.findAll(null, {}, [
      {
        model: UserRole,
        required: true,
        where: { role: ERole.EXECUTIVE },
        include: [
          {
            model: RoleAssignment,
            required: true,
            where: {
              entityId: organization.clusterId,
              entityType: EUserAssignment.CLUSTER,
            },
          },
        ],
      },
    ]);
    const personalAssistants = await this.userRepository.findAll(null, {}, [
      {
        model: UserRole,
        required: true,
        where: { role: ERole.PERSONAL_ASSISTANT },
        include: [
          {
            model: RoleAssignment,
            required: true,
            where: {
              entityId: organization.clusterId,
              entityType: EUserAssignment.CLUSTER,
            },
          },
        ],
      },
    ]);
    const specialAssistants = await this.userRepository.findAll(null, {}, [
      {
        model: UserRole,
        required: true,
        where: { role: ERole.SPECIAL_ASSISTANT },
        include: [
          {
            model: RoleAssignment,
            required: true,
            where: {
              entityId: organization.clusterId,
              entityType: EUserAssignment.CLUSTER,
            },
          },
        ],
      },
    ]);

    return [...executives, ...personalAssistants, ...specialAssistants].map(
      (user) => user.email,
    );
  }

  private async sendRejectNotification(
    review: OperationalPlanReview,
    document: OperationPlan,
    reviewFeedback: string,
    sessionUser: User,
    transaction: Transaction,
  ) {
    const organization = await this.getOrgStructure(document);
    const { headsOfDepartment, managingDirectors, subsidiaryCeos } =
      await this.getTopManagersByDocument(document);

    switch (review.reviewStage) {
      case EOperationalPlanReviewStage.DEPARTMENT_REVIEW:
        const departmentUsers = await this.userRepository.findAll(null, {}, [
          {
            model: UserRole,
            required: true,
            include: [
              {
                model: RoleAssignment,
                required: true,
                where: {
                  entityId: organization.departmentId,
                  entityType: EUserAssignment.DEPARTMENT,
                },
              },
            ],
          },
        ]);
        const emails = departmentUsers
          .map((user) => user.email)
          .filter((email) => email !== sessionUser.email);

        return this.emailService.sendEmail(emails, {
          type: EmailTemplateType.OP_IS_REJECTED,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            rejectedBy: `${sessionUser.firstName} ${sessionUser.lastName}`,
            feedbackContent: reviewFeedback,
          },
        });
      case EOperationalPlanReviewStage.DIVISION_REVIEW:
        if (organization.departmentId) {
          const emails = headsOfDepartment.map((user) => user.email);

          return this.emailService.sendEmail(emails, {
            type: EmailTemplateType.OP_IS_REJECTED,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
              rejectedBy: `${sessionUser.firstName} ${sessionUser.lastName}`,
              feedbackContent: reviewFeedback,
            },
          });
        }

        const departmentsIds = (
          await this.departmentRepository.findAll(
            null,
            {
              divisionId: organization.divisionId,
              hasAnOpPlan: false,
            },
            [],
          )
        ).map((department) => department.id);

        const divisionUsers = await this.userRepository.findAll(null, {}, [
          {
            model: UserRole,
            required: true,
            include: [
              {
                model: RoleAssignment,
                required: true,
                where: {
                  entityId: organization.divisionId,
                  entityType: EUserAssignment.DIVISION,
                },
              },
            ],
          },
        ]);

        const depUsers = await this.userRepository.findAll(null, {}, [
          {
            model: UserRole,
            required: true,
            include: [
              {
                model: RoleAssignment,
                required: true,
                where: {
                  entityId: {
                    [Op.in]: departmentsIds,
                  },
                  entityType: EUserAssignment.DEPARTMENT,
                },
              },
            ],
          },
        ]);
        const divisionEmails = [];
        divisionUsers.forEach((user) => divisionEmails.push(user.email));
        depUsers.forEach((user) => divisionEmails.push(user.email));
        const uniqueEmails = divisionEmails.filter(
          (email) => email !== sessionUser.email,
        );

        return this.emailService.sendEmail(uniqueEmails, {
          type: EmailTemplateType.OP_IS_REJECTED,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            rejectedBy: `${sessionUser.firstName} ${sessionUser.lastName}`,
            feedbackContent: reviewFeedback,
          },
        });
      case EOperationalPlanReviewStage.SUBSIDIARY_REVIEW:
        const subsidiaryUsers = await this.userRepository.findAll(null, {}, [
          {
            model: UserRole,
            required: true,
            include: [
              {
                model: RoleAssignment,
                required: true,
                where: {
                  entityId: organization.subsidiaryId,
                  entityType: EUserAssignment.SUBSIDIARY,
                },
              },
            ],
          },
        ]);
        const subEmails = [];
        subsidiaryUsers.forEach((user) => subEmails.push(user.email));
        const uniqueSubEmails = subEmails.filter(
          (email) => email !== sessionUser.email,
        );

        return this.emailService.sendEmail(uniqueSubEmails, {
          type: EmailTemplateType.OP_IS_REJECTED,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            rejectedBy: `${sessionUser.firstName} ${sessionUser.lastName}`,
            feedbackContent: reviewFeedback,
          },
        });
      case EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW:
        const rejectEmails = [];

        headsOfDepartment.forEach((user) => rejectEmails.push(user.email));
        managingDirectors.forEach((user) => rejectEmails.push(user.email));
        subsidiaryCeos.forEach((user) => rejectEmails.push(user.email));

        const uniqueRejectEmails = [...new Set(rejectEmails)];

        return this.emailService.sendEmail(uniqueRejectEmails, {
          type: EmailTemplateType.OP_IS_REJECTED,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            rejectedBy: `${sessionUser.firstName} ${sessionUser.lastName}`,
            feedbackContent: reviewFeedback,
          },
        });
      case EOperationalPlanReviewStage.EXECUTIVE_REVIEW:
        const rejectExecutiveEmails = [];

        headsOfDepartment.forEach((user) =>
          rejectExecutiveEmails.push(user.email),
        );
        managingDirectors.forEach((user) =>
          rejectExecutiveEmails.push(user.email),
        );
        subsidiaryCeos.forEach((user) =>
          rejectExecutiveEmails.push(user.email),
        );

        const uniqueExecutiveEmails = [...new Set(rejectExecutiveEmails)];
        const rejectedBy = await this.setApprovedBy(
          review,
          document,
          false,
          transaction,
        );

        return this.emailService.sendEmail(uniqueExecutiveEmails, {
          type: EmailTemplateType.OP_IS_REJECTED,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            feedbackContent: reviewFeedback,
            rejectedBy: rejectedBy.approvedFor
              ? `${rejectedBy.firstName} ${rejectedBy.lastName} for ${rejectedBy.approvedFor.firstName} ${rejectedBy.approvedFor.lastName}`
              : `${rejectedBy.firstName} ${rejectedBy.lastName}`,
          },
        });
    }
  }

  private async notifyHeadOfDepartment(
    departmentId: number,
    payload: TEmailPayload,
    transaction: Transaction,
  ) {
    const emails = (
      await this.userRepository.findAll(transaction, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId: departmentId },
            },
          ],
        },
      ])
    ).map((user) => user.email);

    try {
      await this.emailService.sendEmail(emails, payload);
    } catch (err) {
      this.logger.error('Error sending email:', err);
    }
  }

  private async notifyManagingDirector(
    divisionId: number,
    payload: TEmailPayload,
    transaction: Transaction,
  ) {
    const emails = (
      await this.userRepository.findAll(transaction, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.MANAGING_DIRECTOR },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId: divisionId },
            },
          ],
        },
      ])
    ).map((user) => user.email);

    try {
      await this.emailService.sendEmail(emails, payload);
    } catch (err) {
      this.logger.error('Error sending email:', err);
    }
  }

  private async notifySubsidiaryCeo(
    subsidiaryId: number,
    payload: TEmailPayload,
    transaction: Transaction,
  ) {
    const emails = (
      await this.userRepository.findAll(transaction, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.SUBSIDIARY_CEO },
          include: [
            {
              model: RoleAssignment,
              required: true,
              where: { entityId: subsidiaryId },
            },
          ],
        },
      ])
    ).map((user) => user.email);

    try {
      await this.emailService.sendEmail(emails, payload);
    } catch (err) {
      this.logger.error('Error sending email:', err);
    }
  }

  private async notifyPlatformAdministrator(
    payload: TEmailPayload,
    transaction: Transaction,
  ) {
    const emails = (
      await this.userRepository.findAll(transaction, {}, [
        {
          model: UserRole,
          required: true,
          where: { role: ERole.PLATFORM_ADMINISTRATOR },
        },
      ])
    ).map((user) => user.email);

    try {
      await this.emailService.sendEmail(emails, payload);
    } catch (err) {
      this.logger.error('Error sending email:', err);
    }
  }

  async sendApproveNotification(
    review: OperationalPlanReview,
    document: OperationPlan,
    user: User,
    transaction: Transaction,
  ) {
    const organization = await this.getOrgStructure(document);
    const { stage, isFinalReview } = await this.getNextReviewStage(review);

    if (isFinalReview) {
      const { headsOfDepartment, managingDirectors, subsidiaryCeos } =
        await this.getTopManagersByDocument(document);
      const emails = [];

      headsOfDepartment.forEach((user) => emails.push(user.email));
      managingDirectors.forEach((user) => emails.push(user.email));
      subsidiaryCeos.forEach((user) => emails.push(user.email));

      const uniqueEmails = [...new Set(emails)];
      const approvedBy = await this.setApprovedBy(
        review,
        document,
        false,
        transaction,
      );

      try {
        await this.emailService.sendEmail(uniqueEmails, {
          type: EmailTemplateType.OP_IS_APPROVED,
          data: {
            operationPlanName: document.title,
            operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            approvedBy: approvedBy.approvedFor
              ? `by ${approvedBy.firstName} ${approvedBy.lastName} for ${approvedBy.approvedFor.firstName} ${approvedBy.approvedFor.lastName}`
              : `by ${approvedBy.firstName} ${approvedBy.lastName}`,
          },
        });
      } catch (err) {
        this.logger.error('Error sending email:', err);
      }
    }

    switch (stage) {
      case EOperationalPlanReviewStage.DIVISION_REVIEW:
        return this.notifyManagingDirector(
          organization.divisionId,
          {
            type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            },
          },
          transaction,
        );
      case EOperationalPlanReviewStage.PLATFORM_ADMINISTRATOR_REVIEW:
        return this.notifyPlatformAdministrator(
          {
            type: EmailTemplateType.OP_IS_READY_FOR_REVIEW,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
            },
          },
          transaction,
        );
      case EOperationalPlanReviewStage.EXECUTIVE_REVIEW:
        const { headsOfDepartment, managingDirectors, subsidiaryCeos } =
          await this.getTopManagersByDocument(document);
        const emails = [];

        headsOfDepartment.forEach((user) => emails.push(user.email));
        managingDirectors.forEach((user) => emails.push(user.email));
        subsidiaryCeos.forEach((user) => emails.push(user.email));

        const uniqueEmails = [...new Set(emails)];

        try {
          await this.emailService.sendEmail(uniqueEmails, {
            type: EmailTemplateType.OP_IS_CLEARED,
            data: {
              operationPlanName: document.title,
              operationalPlanUrl: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
              approverFirstName: user.firstName,
              approverLastName: user.lastName,
            },
          });
        } catch (err) {
          this.logger.error('Error sending email:', err);
        }
    }
  }

  async sendReopenNotification(document: OperationPlan, user: User) {
    let clusterId: number;
    if (document.entityType === EOperationPlanEntityType.DEPARTMENT) {
      const department = await this.departmentRepository.findOne(
        document.entityId,
      );
      clusterId = department.clusterId;
    } else if (document.entityType === EOperationPlanEntityType.DIVISION) {
      const division = await this.divisionRepository.findOne(document.entityId);
      clusterId = division.clusterId;
    } else if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      const subsidiary = await this.subsidiaryRepository.findOne(
        document.entityId,
      );
      clusterId = subsidiary.clusterId;
    } else {
      this.logger.error(
        `OP re-open error: Unknown entity type for document ${document._id}: ${document.entityType}`,
      );
      return;
    }

    const cc = [];
    const executive = await this.userRepository.getExecutive(clusterId);
    if (executive) cc.push(executive.email);
    const delegated =
      await this.userRepository.getDelegatedAuthority(clusterId);
    if (delegated) cc.push(delegated.email);
    const platformAdministrators = (
      await this.userRepository.findAllPlatformAdmins()
    )
      .map((elem) => elem.email)
      .filter((elem) => elem !== user.email);
    cc.push(...platformAdministrators);

    try {
      await this.emailService.sendEmail(
        [user.email],
        {
          type: EmailTemplateType.OP_IS_REOPENED,
          data: {
            operationPlanName: document.title,
            reopenedBy: `${user.firstName} ${user.lastName}`,
            linkToOp: `${this.config.clientUrl}/operational-plans/${document._id}/review`,
          },
        },
        cc,
      );
    } catch (err) {
      this.logger.error('Error sending email:', err);
    }
  }

  async recallDocument(documentId: string, user: User) {
    const tx = await this.sequelize.transaction();
    try {
      const document = await this.operationPlanRepository.findOne(documentId);
      if (!document) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND,
        );
      }

      // AOP-6910 AC 10.a.iii.1 — same freeze as the reopen path. Reachable
      // because EXECUTIVE_REVIEW is an allowed conversion-gate status: an entity
      // can be archived while a plan sits in exec review, and that plan still
      // has an open PENDING review row the requester could recall. Recall does
      // not go through `checkOPermissions`, so its archived block is here.
      if (
        await this.operationPlanService.belongsToArchivedEntity(
          document.entityType,
          document.entityId,
        )
      ) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP,
        );
      }

      const existedReview = await this.operationalPlanReviewRepository.findAll(
        null,
        {
          documentId: documentId,
          isClosed: false,
          requesterId: user.id,
          status: {
            [Op.notIn]: [
              EOperationalPlanReviewStatus.APPROVED,
              EOperationalPlanReviewStatus.REJECTED,
              EOperationalPlanReviewStatus.ALTERED,
            ],
          },
        },
      );

      const unreachableStatus =
        await this.operationPlanRepository.findOne(documentId);

      if (existedReview.length === 0) {
        // Self-heal: previous-year plans pushed into DIV/DEPT/SUB by the
        // pre-Bug-1 recall flow have no open review row (the old
        // `updateByDocumentId(stage, {status: PENDING})` matched zero rows for
        // simplified-flow plans, because no such row was ever created). Allow
        // recall to reset their status to DRAFT through the standard path:
        // `getPreviousStatusForRecall` returns DRAFT for simplified flows, and
        // the org-level re-open block below is skipped because DRAFT is not in
        // its include list. `deleteByDocumentId` for the current stage below
        // is a harmless no-op when no rows exist.
        const currentYear = new Date().getFullYear();
        const stuckLegacyPlan =
          unreachableStatus?.year < currentYear &&
          [
            EOperationPlanStatus.DIVISION_REVIEW,
            EOperationPlanStatus.DEPARTMENT_REVIEW,
            EOperationPlanStatus.SUBSIDIARY_REVIEW,
          ].includes(unreachableStatus?.status);

        if (!stuckLegacyPlan) {
          throw new BadRequestException(
            OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.RECALL_NOT_AVAILABLE,
          );
        }
      }
      if (
        unreachableStatus.status === EOperationPlanStatus.CLEARED ||
        unreachableStatus.status === EOperationPlanStatus.EXECUTIVE_REVIEW
      ) {
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.RECALL_NOT_REACHABLE,
        );
      }

      const currentStatus = document.status;
      const previousStatus = await this.getPreviousStatusForRecall(document);
      await this.operationPlanRepository.update(document._id, {
        status: previousStatus,
      } as unknown as OperationPlan);

      const reviewStageToDelete = currentStatus;
      await this.operationalPlanReviewRepository.deleteByDocumentId(
        documentId,
        reviewStageToDelete,
        tx,
      );

      if (
        [
          EOperationPlanStatus.DIVISION_REVIEW,
          EOperationPlanStatus.DEPARTMENT_REVIEW,
          EOperationPlanStatus.SUBSIDIARY_REVIEW,
        ].includes(previousStatus)
      ) {
        const reviewStageToUpdate =
          previousStatus === EOperationPlanStatus.DIVISION_REVIEW
            ? EOperationalPlanReviewStage.DIVISION_REVIEW
            : previousStatus === EOperationPlanStatus.DEPARTMENT_REVIEW
              ? EOperationalPlanReviewStage.DEPARTMENT_REVIEW
              : EOperationalPlanReviewStage.SUBSIDIARY_REVIEW;
        await this.operationalPlanReviewRepository.updateByDocumentId(
          documentId,
          reviewStageToUpdate,
          { status: EOperationalPlanReviewStatus.PENDING },
          tx,
        );
      }
      await tx.commit();

      await this.logOpPlanAction(EAuditAction.RECALL, document, user, {
        previousStatus: currentStatus,
        newStatus: previousStatus,
      });
    } catch (error) {
      await tx.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async reviewerEditedDocument(documentId: string, user: User) {
    const transaction = await this.sequelize.transaction();
    try {
      const review = await this.operationalPlanReviewRepository.findReview({
        where: {
          documentId,
          status: EOperationalPlanReviewStatus.PENDING,
          isClosed: false,
        },
        throwError: true,
        transaction,
      });

      await review.update(
        {
          reviewerId: user.id,
          status: EOperationalPlanReviewStatus.ALTERED,
        },
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw new HttpException(
        error?.response || error?.message,
        error?.status || 500,
      );
    }
  }

  async getPreviousStatusForRecall(document: OperationPlan) {
    let departmentId: number;
    let divisionId: number;
    let subsidiaryId: number;

    if (document.entityType === EOperationPlanEntityType.DEPARTMENT) {
      departmentId = document.entityId;
      const department = await this.departmentRepository.findOne(
        document.entityId,
      );
      divisionId = department.divisionId;
    }

    if (document.entityType === EOperationPlanEntityType.DIVISION) {
      const division = await this.divisionRepository.findOne(document.entityId);
      divisionId = document.entityId;
    }

    if (document.entityType === EOperationPlanEntityType.SUBSIDIARY) {
      subsidiaryId = document.entityId;
    }

    // Previous-year plans use the simplified review flow (Draft -> PA -> Cleared
    // -> Executive review). Recall from any review stage must land in Draft in a
    // single step. Mirrors the simplified-review branch in
    // `getPreviousDocumentStatus`. Also unsticks legacy plans that were pushed
    // into DIV/DEPT/SUB by the pre-fix recall logic (Bug 1 cascade).
    const currentYear = new Date().getFullYear();
    const simplifiedReview = document?.year < currentYear;
    if (
      simplifiedReview &&
      [
        EOperationPlanStatus.EXECUTIVE_REVIEW,
        EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW,
        EOperationPlanStatus.DIVISION_REVIEW,
        EOperationPlanStatus.DEPARTMENT_REVIEW,
        EOperationPlanStatus.SUBSIDIARY_REVIEW,
      ].includes(document.status)
    ) {
      return EOperationPlanStatus.DRAFT;
    }

    switch (document.status) {
      case EOperationPlanStatus.EXECUTIVE_REVIEW:
        if (divisionId) {
          return EOperationPlanStatus.DIVISION_REVIEW;
        } else if (departmentId) {
          return EOperationPlanStatus.DEPARTMENT_REVIEW;
        } else if (subsidiaryId) {
          return EOperationPlanStatus.SUBSIDIARY_REVIEW;
        }
        // Same `undefined` hazard as `getPreviousDocumentStatus`: the caller
        // writes the result onto the plan's `status`, so refuse the recall
        // rather than corrupt the document (AOP-6974).
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.RECALL_NOT_AVAILABLE,
        );
      case EOperationPlanStatus.PLATFORM_ADMINISTRATOR_REVIEW:
        if (divisionId) {
          return EOperationPlanStatus.DIVISION_REVIEW;
        } else if (departmentId) {
          return EOperationPlanStatus.DEPARTMENT_REVIEW;
        } else if (subsidiaryId) {
          return EOperationPlanStatus.SUBSIDIARY_REVIEW;
        }
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.RECALL_NOT_AVAILABLE,
        );
      case EOperationPlanStatus.DIVISION_REVIEW:
        if (departmentId) {
          return EOperationPlanStatus.DEPARTMENT_REVIEW;
        }
        return EOperationPlanStatus.DRAFT;
      case EOperationPlanStatus.DEPARTMENT_REVIEW:
        return EOperationPlanStatus.DRAFT;
      case EOperationPlanStatus.SUBSIDIARY_REVIEW:
        return EOperationPlanStatus.DRAFT;
      default:
        throw new BadRequestException(
          OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.RECALL_NOT_AVAILABLE,
        );
    }
  }
}
