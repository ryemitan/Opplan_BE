import { ICommonErrorVocabularyInterface } from '@common/interfaces/error.interface';

export const COMMON_ERROR_VOCABULARY: ICommonErrorVocabularyInterface =
  Object.freeze({
    ENTITY_NOT_FOUND: {
      error_code: 2,
      message: 'Entity not found',
    },
    FORBIDDEN: {
      error_code: 3,
      message: 'Not enough rights to perform this action',
    },
  });
