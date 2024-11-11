import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const PROGRESS_REPORTING_ERROR_VOCABULARY = {
  STEP_NOT_FOUND: {
    error_code: 82,
    message: 'Step is not found',
  },
  STEP_ALREADY_COMPLETED: {
    error_code: 83,
    message: 'Step is already completed',
  },
  ACCESS_TO_STEP_DENIED: {
    error_code: 84,
    message: 'Access to step denied',
  },
} as const satisfies IErrorVocabulary;
