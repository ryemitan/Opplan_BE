import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const SYSTEM_ERROR_VOCABULARY = {
  DUPLICATE_ERROR_CODE: {
    error_code: 1,
    message: 'Duplicate error_code found',
  },
  OP_PLAN_ARCHIVE_RETENTION_INVALID: {
    error_code: 170,
    message: 'Must be an integer number greater than 2',
  },
} as const satisfies IErrorVocabulary;
