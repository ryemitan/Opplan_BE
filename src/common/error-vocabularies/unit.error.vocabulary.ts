import { IUnitErrorVocabulary } from '@common/interfaces/error.interface';

export const UNIT_ERROR_VOCABULARY: Readonly<IUnitErrorVocabulary> = {
  UNIT_NOT_FOUND: {
    error_code: 42,
    message: 'Unit not found',
  },
};
