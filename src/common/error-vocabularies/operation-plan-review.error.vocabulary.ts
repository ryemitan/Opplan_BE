import { IOperationPlanReviewErrorVocabulary } from '@common/interfaces/error.interface';

export const OPERATION_PLAN_REVIEW_ERROR_VOCABULARY: IOperationPlanReviewErrorVocabulary =
  Object.freeze({
    OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND: {
      error_code: 27,
      message: 'Operational plan document not found',
    },
    ACTIVE_REVIEW_IS_OPENED: {
      error_code: 28,
      message: 'Active review is opened',
    },
    CANNOT_FIND_REVIEW: {
      error_code: 33,
      message: 'Cannot find a review',
    },
  });
