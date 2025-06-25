import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const PDF_ERROR_VOCABULARY = {
  PDF_NOT_FOUND: {
    error_code: 81,
    message: 'PDF is not found',
  },
  IMAGE_NOT_FOUND: {
    error_code: 106,
    message: 'Image is not found',
  },
} as const satisfies IErrorVocabulary;
