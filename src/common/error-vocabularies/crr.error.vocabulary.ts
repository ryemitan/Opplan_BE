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
  ERROR_REPORT_NOT_AVAILABLE_FOR_VALIDATED_VERSIONS: {
    error_code: 152,
    message: 'Error report is not available for validated versions',
  },
  ONLY_INVALIDATED_VERSIONS_CAN_BE_DELETED: {
    error_code: 153,
    message: 'Only invalidated versions can be deleted',
  },
} as const satisfies IErrorVocabulary;
