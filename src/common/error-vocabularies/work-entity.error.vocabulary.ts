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
  WORK_ENTITY_ATTACHED_TO_OP: {
    error_code: 137,
    message: 'Cannot modify work entity because it is attached to OP',
  },
  INVALID_NAME: {
    error_code: 138,
    message: 'Name uniqueness violation',
  },
  WORK_ENTITY_WITH_CHILDREN_CANNOT_BE_DELETED: {
    error_code: 139,
    message: 'Work entity with children cannot be deleted',
  },
  WORK_ENTITY_ACCESS_FORBIDDEN: {
    error_code: 140,
    message: 'Forbidden to access work entity',
  },
} as const satisfies IErrorVocabulary;
