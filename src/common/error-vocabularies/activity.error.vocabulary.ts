import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const ACTIVITY_ERROR_VOCABULARY = {
  WRONG_RESPONSIBLE: {
    error_code: 22,
    message:
      'Responsible can be either only the division or only the department',
  },
  NOT_UNIQUE_NAME: {
    error_code: 23,
    message: 'Activity with the same name already exists',
  },
  NO_RESPONSIBLE_PROGRAMME_INITIATIVE: {
    error_code: 24,
    message:
      'Programmes and initiatives cannot have responsible department or division',
  },
  CANNOT_MODIFY_RESPONSIBLE: {
    error_code: 25,
    message:
      'Cannot modify responsible because activity already attached to OP',
  },
  ACTIVITY_NOT_FOUND: {
    error_code: 26,
    message: 'Activity not found',
  },
  ACTIVITY_CAN_BE_DELETED: {
    error_code: 71,
    message: 'Activity can not be deleted because it used in OP',
  },
  FORBIDDEN_TO_CREATE_ACTIVITY: {
    error_code: 85,
    message: 'Forbidden to create activity in division or department',
  },
  FORBIDDEN_TO_UPDATE_ACTIVITY: {
    error_code: 86,
    message: 'Forbidden to update activity in division or department',
  },
} as const satisfies IErrorVocabulary;
