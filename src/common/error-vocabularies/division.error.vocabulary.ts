import { IDivisionErrorVocabularyInterface } from '@common/interfaces/error.interface';

export const DIVISION_ERROR_VOCABULARY: IDivisionErrorVocabularyInterface =
  Object.freeze({
    DIVISION_NOT_FOUND: {
      error_code: 10,
      message: 'Division not found',
    },
    DIVISION_CAN_NOT_BE_DELETED: {
      error_code: 12,
      message: 'Division with associations can not be deleted',
    },
  });
