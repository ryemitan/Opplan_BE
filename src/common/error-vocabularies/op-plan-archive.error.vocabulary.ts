import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OP_PLAN_ARCHIVE_ERROR_VOCABULARY = {
  PLAN_NOT_FOUND: {
    error_code: 200,
    message: 'Operation plan not found',
  },
  PLAN_ALREADY_ARCHIVED: {
    error_code: 201,
    message: 'Operation plan is already archived',
  },
  CANNOT_ARCHIVE_CURRENT_OR_FUTURE_YEAR: {
    error_code: 202,
    message: 'Only operation plans from previous years can be archived',
  },
  PLAN_HAS_UNPUBLISHED_CHANGES: {
    error_code: 203,
    message: 'Operation plan has unpublished changes and cannot be archived',
  },
  PLAN_IS_ARCHIVED: {
    error_code: 204,
    message: 'Operation plan is archived and is read-only',
  },
  PLAN_NOT_ARCHIVED: {
    error_code: 205,
    message: 'Operation plan is not archived',
  },
} as const satisfies IErrorVocabulary;
