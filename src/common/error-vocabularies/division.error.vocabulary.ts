import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const DIVISION_ERROR_VOCABULARY = {
  DIVISION_NOT_FOUND: {
    error_code: 10,
    message: 'Division not found',
  },
  DIVISION_CAN_NOT_BE_DELETED: {
    error_code: 14,
    message: 'Division with associations can not be deleted',
  },
  DIVISION_LINKED_TO_ARCHIVED_DEPARTMENT_CANNOT_DELETE: {
    error_code: 284,
    message:
      'This Division was created by upgrading a Department that owns historical operation plans; deleting it would orphan them',
  },
} as const satisfies IErrorVocabulary;
