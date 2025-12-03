import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const CRR_ERROR_VOCABULARY = {
  CRR_SUBCATEGORY_NOT_FOUND: {
    error_code: 146,
    message: 'CRR subcategory not found',
  },
} as const satisfies IErrorVocabulary;
