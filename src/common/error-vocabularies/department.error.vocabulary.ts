import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const DEPARTMENT_ERROR_VOCABULARY = {
  DEPARTMENT_NOT_FOUND: {
    error_code: 11,
    message: 'Department not found',
  },
  DEPARTMENT_CAN_NOT_BE_DELETED: {
    error_code: 99,
    message: 'Department with associations can not be deleted',
  },
} as const satisfies IErrorVocabulary;
