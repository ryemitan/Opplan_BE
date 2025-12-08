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
  CRR_GL_SUBHEAD_VERSION_DUPLICATE: {
    error_code: 149,
    message: 'CRR GL Subhead version with the same data already exists',
  },
  CRR_GL_SUBHEAD_VERSION_CREATE_FAILED: {
    error_code: 150,
    message: 'Failed to create CRR GL Subhead version',
  },
} as const satisfies IErrorVocabulary;
