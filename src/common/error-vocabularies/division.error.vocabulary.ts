import { IDivisionErrorVocabulary } from '@common/interfaces/error.interface';

export const DIVISION_ERROR_VOCABULARY: IDivisionErrorVocabulary =
  Object.freeze({
    DIVISION_NOT_FOUND: {
      error_code: 10,
      message: 'Division not found',
    },
  });
