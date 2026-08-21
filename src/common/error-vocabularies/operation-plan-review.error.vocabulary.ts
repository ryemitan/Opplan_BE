import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OPERATION_PLAN_REVIEW_ERROR_VOCABULARY = {
  OPERATIONAL_PLAN_DOCUMENT_NOT_FOUND: {
    error_code: 27,
    message: 'Operational plan document not found',
  },
  RECALL_NOT_AVAILABLE: {
    error_code: 97,
    message: 'Recall is not available',
  },
  RECALL_NOT_REACHABLE: {
    error_code: 96,
    message: 'Recall is not reachable',
  },
  REJECT_NOT_AVAILABLE: {
    error_code: 166,
    message: 'Reject is not available',
  },
  ACTIVE_REVIEW_IS_OPENED: {
    error_code: 28,
    message: 'Active review is opened',
  },
  CANNOT_FIND_REVIEW: {
    error_code: 44,
    message: 'Cannot find a review',
  },
  ONLY_PLATFORM_ADMIN_CAN_APPROVE: {
    error_code: 45,
    message: 'Only platform administrator can approve review',
  },
  ONLY_HEAD_OF_DEPARTMENT_CAN_APPROVE: {
    error_code: 46,
    message: 'Only head of department can approve review',
  },
  ONLY_MANAGING_DIRECTOR_CAN_APPROVE: {
    error_code: 37,
    message: 'Only managing director can approve review',
  },
  ONLY_EXECUTIVE_CAN_APPROVE: {
    error_code: 77,
    message: 'Only executive can approve review',
  },
  ONLY_PLATFORM_ADMIN_CAN_REJECT: {
    error_code: 34,
    message: 'Only platform administrator can reject review',
  },
  ONLY_HEAD_OF_DEPARTMENT_CAN_REJECT: {
    error_code: 35,
    message: 'Only head of department can reject review',
  },
  ONLY_MANAGING_DIRECTOR_CAN_REJECT: {
    error_code: 36,
    message: 'Only managing director can reject review',
  },
  ONLY_EXECUTIVE_CAN_REJECT: {
    error_code: 78,
    message: 'Only executive can reject review',
  },
  USER_CANNOT_REQUEST_EXECUTIVE_REVIEW: {
    error_code: 79,
    message: 'User cannot request executive review',
  },
  CANNOT_APPROVE_REJECT_DOCUMENT_SOMEONE_IS_EDITING: {
    error_code: 90,
    message: 'Cannot approve or reject a review someone is still editing ao OP',
  },
  REVIEW_FEEDBACK_NOT_FOUND: {
    error_code: 91,
    message: 'Cannot found review feedback',
  },
  FORBIDDEN_TO_MANIPULATE_WITH_FEEDBACK_RESPONSE: {
    error_code: 92,
    message: 'Cannot update/delete feedback review',
  },
  CANNOT_REOPEN_OP: {
    error_code: 93,
    message: "Cannot reopen OP because it's status is not approved",
  },
  FEEDBACK_NOT_FOUND: {
    error_code: 94,
    message: 'Feedback not found',
  },
  CANNOT_REQUEST_REVIEW_DOCUMENT_SOMEONE_IS_EDITING: {
    error_code: 95,
    message: 'Cannot request a review someone is still editing an OP',
  },
  DUPLICATE_WAS_HANDLED: {
    error_code: 129,
    message: 'Duplicate has already been handled: resolved / rejected',
  },
  CANNOT_FIND_DUPLICATE: {
    error_code: 130,
    message: 'Cannot find duplicate',
  },
  DUPLICATE_CANNOT_BE_HANDLED_WRONG_OP_STATUS: {
    error_code: 142,
    message:
      'Duplicate cannot be handled because OP is not in plartform admin review status',
  },
  UNRESOLVED_DUPLICATES_EXIST: {
    error_code: 143,
    message: 'Operation Plan has unresolved duplicates',
  },
  UNRESOLVED_COMMENTS_EXIST: {
    error_code: 206,
    message:
      'Cannot clear OP-Plan. Please resolve all unresolved comments before submitting.',
  },
  ONLY_CEO_CAN_APPROVE: {
    error_code: 164,
    message: 'Only CEO of subsidiary can approve review',
  },
  ONLY_CEO_CAN_REJECT: {
    error_code: 165,
    message: 'Only CEO of subsidiary can reject review',
  },
  EXECUTIVE_CAN_APPROVE_REJECT_ONLY_REPORTING_TO_CLUSTER: {
    error_code: 167,
    message:
      'Executive can approve or reject reviews for entities that belong to the cluster they are assigned to',
  },
  /**
   * AOP-6910 AC 10.a.iii.1 — one code for both ways a frozen entity's plan
   * could be moved back into an editable state: reopen (from Approved) and
   * recall (from an open review, reachable because EXECUTIVE_REVIEW is an
   * allowed conversion-gate status). Per-action tooltip copy is FE-owned.
   */
  CANNOT_REOPEN_ARCHIVED_ENTITY_OP: {
    error_code: 283,
    message:
      'This OP Plan belongs to an archived entity and can no longer be reopened or recalled',
  },
} as const satisfies IErrorVocabulary;
