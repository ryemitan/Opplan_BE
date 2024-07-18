import { IDepartmentErrorVocabulary } from '@common/interfaces/error.interface';

export const DEPARTMENT_ERROR_VOCABULARY: IDepartmentErrorVocabulary =
  Object.freeze({
    DEPARTMENT_NOT_FOUND: {
      error_code: 11,
      message: 'Department not found',
    },
  });
