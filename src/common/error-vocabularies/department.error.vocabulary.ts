import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const DEPARTMENT_ERROR_VOCABULARY = {
  DEPARTMENT_NOT_FOUND: {
    error_code: 11,
    message: 'Department not found',
  },
} as const satisfies IErrorVocabulary;
