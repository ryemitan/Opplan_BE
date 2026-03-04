import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const SUBSIDIARY_ERROR_VOCABULARY = {
  SUBSIDIARY_NOT_FOUND: {
    error_code: 158,
    message: 'Subsidiary not found',
  },
  SUBSIDIARY_CAN_NOT_BE_DELETED: {
    error_code: 159,
    message: 'Subsidiary with associations can not be deleted',
  },
} as const satisfies IErrorVocabulary;
