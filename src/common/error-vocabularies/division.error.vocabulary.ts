import { IDivisionErrorVocabulary } from '@common/interfaces/error.interface';

export const DIVISION_ERROR_VOCABULARY: IDivisionErrorVocabulary =
  Object.freeze({
    DIVISION_NOT_FOUND: {
      error_code: 10,
      message: 'Division not found',
    },
    DIVISION_CAN_NOT_BE_DELETED: {
      error_code: 14,
      message: 'Division with associations can not be deleted',
    },
  });
