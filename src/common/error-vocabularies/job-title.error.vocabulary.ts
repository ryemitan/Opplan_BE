import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const JOB_TITLE_ERROR_VOCABULARY = {
  JOB_TITLE_WITH_SUCH_SHORT_NAME_ALREADY_EXISTS: {
    error_code: 18,
    message: 'Job title with such short name already exists',
  },
  JOB_TITLE_WITH_SUCH_FULL_NAME_ALREADY_EXISTS: {
    error_code: 19,
    message: 'Job title with such full name already exists',
  },
  JOB_TITLE_NOT_FOUND: {
    error_code: 47,
    message: 'Job title not found',
  },
  JOB_TITLE_IN_USE: {
    error_code: 98,
    message: 'Job title used by users can not be deleted',
  },
} as const satisfies IErrorVocabulary;
