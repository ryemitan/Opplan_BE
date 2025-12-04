import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const CRR_ERROR_VOCABULARY = {
  CRR_GL_SUBHEAD_NOT_FOUND: {
    error_code: 146,
    message: 'CRR GL Subhead not found',
  },
  CRR_GL_SUBHEAD_VERSION_NOT_FOUND: {
    error_code: 147,
    message: 'CRR GL Subhead version not found',
  },
} as const satisfies IErrorVocabulary;
