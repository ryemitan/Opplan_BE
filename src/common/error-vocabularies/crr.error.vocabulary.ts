import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const CRR_ERROR_VOCABULARY = {
  CRR_SUBCATEGORY_NOT_FOUND: {
    error_code: 146,
    message: 'CRR subcategory not found',
  },
  CRR_SUBCATEGORY_VERSION_NOT_FOUND: {
    error_code: 147,
    message: 'CRR subcategory version not found',
  },
} as const satisfies IErrorVocabulary;
