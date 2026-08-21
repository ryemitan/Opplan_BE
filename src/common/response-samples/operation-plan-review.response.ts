import { OPERATION_PLAN_REVIEW_ERROR_VOCABULARY } from '@common/error-vocabularies/operation-plan-review.error.vocabulary';
import { IBaseResponseSample } from '@common/interfaces/response-samples.interface';

export const baseOperationPlanResponse: IBaseResponseSample = {
  status: 201,
  description: 'operational plan review',
};

export const operationalPlanNotFound: IBaseResponseSample = {
  status: 400,
  description: 'Operational plan document not found',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND.message,
    },
  },
};

export const activeReviewIsOpened: IBaseResponseSample = {
  status: 400,
  description: 'Active operational plan review is opened',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ACTIVE_REVIEW_IS_OPENED
          .error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ACTIVE_REVIEW_IS_OPENED.message,
    },
  },
};

export const cannotFindReviewResponse: IBaseResponseSample = {
  status: 400,
  description: 'Active operational plan review is opened',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_FIND_REVIEW.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_FIND_REVIEW.message,
    },
  },
};

export const onlyPlatformAdminCanApproveResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only platform admin can approve',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_APPROVE
          .error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_APPROVE
          .message,
    },
  },
};

export const onlyManagingDirectorCanApproveResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only managing director can approve',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .ONLY_MANAGING_DIRECTOR_CAN_APPROVE.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .ONLY_MANAGING_DIRECTOR_CAN_APPROVE.message,
    },
  },
};

export const onlyHeadOfDepartmentCanApproveResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only head of department can approve',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .ONLY_HEAD_OF_DEPARTMENT_CAN_APPROVE.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .ONLY_HEAD_OF_DEPARTMENT_CAN_APPROVE.message,
    },
  },
};

export const onlyCeoCanApproveResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only CEO of subsidiary can approve',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_CEO_CAN_APPROVE.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_CEO_CAN_APPROVE.message,
    },
  },
};

export const onlyPlatformAdminCanRejectResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only platform admin can reject',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_REJECT
          .error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_PLATFORM_ADMIN_CAN_REJECT
          .message,
    },
  },
};

export const onlyManagingDirectorCanRejectResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only managing director can reject',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_MANAGING_DIRECTOR_CAN_REJECT
          .error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_MANAGING_DIRECTOR_CAN_REJECT
          .message,
    },
  },
};

export const onlyHeadOfDepartmentCanRejectResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only head of department can reject',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .ONLY_HEAD_OF_DEPARTMENT_CAN_REJECT.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY
          .ONLY_HEAD_OF_DEPARTMENT_CAN_REJECT.message,
    },
  },
};

export const onlyCeoCanRejectResponse: IBaseResponseSample = {
  status: 400,
  description: 'Only CEO of subsidiary can reject',
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_CEO_CAN_REJECT.error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.ONLY_CEO_CAN_REJECT.message,
    },
  },
};

export const reviewFeedbackResponse: IBaseResponseSample = {
  status: 200,
  description: 'OP review feedbacks',
  schema: {
    example: {
      count: 1,
      rows: [
        {
          id: 1,
          content: 'Document needs some changes',
          reviewId: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    },
  },
};

/**
 * AOP-6910 — the reopen/recall 400s in the vocabulary envelope. Swagger keys
 * responses by status, so the reachable business codes share one entry instead
 * of the generic `commonValidationErrorResponse`, whose example is the
 * ValidationPipe shape (`message: string[]`) rather than `{error_code, message}`.
 */
export const reopenRecallBlockedResponse: IBaseResponseSample = {
  status: 400,
  description: [
    'Cannot reopen / recall. Causes:',
    `${OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_OP.error_code} — the plan is not Approved (reopen only);`,
    `${OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP.error_code} — the owning Department/Division has been archived by a conversion;`,
    `${OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND.error_code} — no such plan.`,
  ].join(' '),
  schema: {
    example: {
      error_code:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP
          .error_code,
      message:
        OPERATION_PLAN_REVIEW_ERROR_VOCABULARY.CANNOT_REOPEN_ARCHIVED_ENTITY_OP
          .message,
    },
  },
};
