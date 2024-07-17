import { ISystemErrorVocabulary } from '@common/interfaces/error.interface';

export const SYSTEM_ERROR_VOCABULARY: ISystemErrorVocabulary = Object.freeze({
  DUPLICATE_ERROR_CODE: {
    error_code: 1,
    message: 'Duplicate error_code found',
  },
});
