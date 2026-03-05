import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const ROLE_ERROR_VOCABULARY = {
  WRONG_ROLE_TITLE: {
    error_code: 39,
    message: 'Wrong role title',
  },
  WRONG_ROLE_ASSIGNMENT_COMBINATION: {
    error_code: 41,
    message: 'Wrong role assignment combination',
  },
} as const satisfies IErrorVocabulary;
