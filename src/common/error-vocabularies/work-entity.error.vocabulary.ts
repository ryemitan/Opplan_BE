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
  INVALID_NAME_FOR_INITIATIVE_OR_PROGRAMME: {
    error_code: 138,
    message: 'This already exists as an Initiative or Programme.',
  },
  INVALID_NAME_FOR_PROJECT_OR_KEY_ACTIVITY: {
    error_code: 139,
    message: 'This already exists. It can be used in the OP plan builder.',
  },
  WORK_ENTITY_WITH_CHILDREN_CANNOT_BE_DELETED: {
    error_code: 140,
    message: 'Work entity with children cannot be deleted',
  },
  WORK_ENTITY_ACCESS_FORBIDDEN: {
    error_code: 141,
    message: 'Forbidden to access work entity',
  },
  RESPONSIBLE_NOT_FOUND: {
    error_code: 151,
    message: 'Responsible division or department not found',
  },
  EMPTY_FILE_UPLOAD: {
    error_code: 154,
    message: 'The file is empty. Please fill in and upload again',
  },
  INVALID_IMPORT_HEADERS: {
    error_code: 155,
    message: 'File format is invalid or missing required columns.',
  },
} as const satisfies IErrorVocabulary;
