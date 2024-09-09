import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const MEASURE_ERROR_VOCABULARY = {
  NOT_FOUND: {
    error_code: 74,
    message: 'Measure not found',
  },
  DUPLICATE_MEASURE: {
    error_code: 75,
    message: 'Measure with this name already exists',
  },
  CAN_NOT_DELETE_MEASURE: {
    error_code: 76,
    message: 'Cannot delete measure. It is used in the following OP plans:',
  },
} as const satisfies IErrorVocabulary;
