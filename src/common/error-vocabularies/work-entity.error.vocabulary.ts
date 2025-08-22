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
    message: 'typeId and name are required for new entities',
  },
} as const satisfies IErrorVocabulary;
