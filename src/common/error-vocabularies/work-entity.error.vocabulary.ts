import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const WORK_ENTITY_ERROR_VOCABULARY = {
  WORK_ENTITY_NOT_FOUND: {
    error_code: 133,
    message: 'Work entity not found',
  },
  INVALID_HIERARCHY: {
    error_code: 134,
    message: 'Violation of work entity hierarchy. Please check payload.',
  },
  INVALID_PAYLOAD: {
    error_code: 135,
    message: 'Invalid payload',
  },
  WRONG_RESPONSIBLE: {
    error_code: 136,
    message:
      'Responsible can be either only the division or only the department',
  },
} as const satisfies IErrorVocabulary;
