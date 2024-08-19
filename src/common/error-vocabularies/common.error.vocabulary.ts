import { ICommonErrorVocabulary } from '@common/interfaces/error.interface';

export const COMMON_ERROR_VOCABULARY: ICommonErrorVocabulary = Object.freeze({
  ENTITY_NOT_FOUND: {
    error_code: 2,
    message: 'Entity not found',
  },
  FORBIDDEN: {
    error_code: 3,
    message: 'Not enough rights to perform this action',
  },
  DUPLICATE_SHORT_NAME: {
    error_code: 32,
    message:
      'Duplicate short name; must be unique in all organizational functions.',
  },
  ENTITY_WITH_ASSIGNED_USERS_CAN_NOT_BE_DELETED: {
    error_code: 48,
    message: 'Entity with assigned users can not be deleted',
  },
});
