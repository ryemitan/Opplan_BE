import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OPERATION_PLAN_ERROR_VOCABULARY = {
  WRONG_OPERATION_PLAN_ENTITY_TYPE: {
    error_code: 16,
    message: 'Wrong operation plan entity type',
  },
  OPERATION_PLAN_NOT_FOUND: {
    error_code: 17,
    message: 'Operation plan not found',
  },
  OPERATION_PLAN_ALREADY_EXISTS: {
    error_code: 33,
    message: 'Operation plan already exists',
  },
  OPERATION_PLAN_ACCESS_DENIED: {
    error_code: 67,
    message: 'Operation plan access denied',
  },
  OPERATION_PLAN_CAN_NOT_BE_CREATED: {
    error_code: 68,
    message: 'Operation plan can not be created',
  },
  ERROR_WHILE_GENERATING_PDF: {
    error_code: 70,
    message: 'Error while generating PDF',
  },
  CAN_NOT_ACCESS_PREVIOUS_VERSION: {
    error_code: 80,
    message: 'Cannot access previous version of document, access denied',
  },
  COPY_ALREADY_CREATED: {
    error_code: 81,
    message: 'Copy already created',
  },
  OP_CAN_NOT_BE_PUBLISHED_AUTOMATICALLY: {
    error_code: 82,
    message: 'Operation plan can not be published automatically',
  },
  CANNOT_UPLOAD_MORE_ATTACHMENTS: {
    error_code: 87,
    message: 'Limit reached. You can upload only 10 files.',
  },
  ATTACHMENT_NOT_FOUND: {
    error_code: 88,
    message: 'Cannot find attachment by id.',
  },
  FORBIDDEN_TO_GET_ATTACHMENT: {
    error_code: 89,
    message: 'Forbidden to get an attachment',
  },
  DEPARTMENT_NOT_FOUND: {
    error_code: 102,
    message: 'Department not found',
  },
  UNIT_NOT_FOUND: {
    error_code: 103,
    message: 'Unit not found',
  },
  DIVISION_NOT_FOUND: {
    error_code: 104,
    message: 'Division not found',
  },
  WORK_PROGRAMS_NOT_FOUND: {
    error_code: 128,
    message: 'Work programs not found',
  },
  OPERATION_PLAN_YEAR_NOT_ALLOWED: {
    error_code: 131,
    message: 'Operation plan year is not allowed',
  },
  OPERATION_PLAN_CONFIG_NOT_FOUND: {
    error_code: 132,
    message: 'Operation plan config not found',
  },
  SUBSIDIARY_NOT_FOUND: {
    error_code: 161,
    message: 'Subsidiary not found',
  },
  INVALID_ENTITY_TYPE: {
    error_code: 162,
    message: 'Invalid entity type',
  },
  OP_PLAN_COMMENT_INVALID_COPY: {
    error_code: 171,
    message: 'Invalid or unauthorized operation plan copy for comments',
  },
  OP_PLAN_COMMENT_ANCHOR_NOT_FOUND: {
    error_code: 172,
    message: 'Comment anchor does not match any item in the current plan copy',
  },
  OP_PLAN_COMMENT_ANCHOR_NOT_ALLOWED: {
    error_code: 173,
    message: 'Comments are not allowed on this field',
  },
  OP_PLAN_COMMENT_NOT_FOUND: {
    error_code: 174,
    message: 'Comment not found',
  },
  OP_PLAN_COMMENT_FORBIDDEN: {
    error_code: 175,
    message: 'Forbidden to perform this action on comment',
  },
  OP_PLAN_COMMENT_HAS_REPLIES: {
    error_code: 176,
    message: 'Comment has replies and cannot be modified',
  },
  OP_PLAN_COMMENT_WRONG_STATE: {
    error_code: 177,
    message: 'Comment is in a state that does not allow this action',
  },
  OP_PLAN_COMMENT_REPLY_NOT_FOUND: {
    error_code: 178,
    message: 'Reply not found',
  },
  OP_PLAN_COMMENT_INVALID_MENTION_USER_IDS: {
    error_code: 179,
    message:
      'One or more mentioned user ids are invalid or cannot access this operation plan',
  },
  NO_PUBLISHED_TEMPLATE_FOR_YEAR: {
    error_code: 180,
    message:
      'No template has been published for the selected year. Please contact a Platform Administrator.',
  },
} as const satisfies IErrorVocabulary;
