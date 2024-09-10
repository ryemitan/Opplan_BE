import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const TARGET_TYPE_ERROR_VOCABULARY = {
  NOT_FOUND: {
    error_code: 73,
    message: 'Target type not found',
  },
} as const satisfies IErrorVocabulary;
