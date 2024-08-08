import { IContentErrorVocabulary } from '@common/interfaces/error.interface';
import { MAX_FILE_SIZE_MB_FOR_USERS_UPLOAD_FOM_CSV } from '@common/constanst/constants';

export const CONTENT_ERROR_VOCABULARY: IContentErrorVocabulary = Object.freeze({
  EMPTY_FILE_PROVIDED: {
    error_code: 4,
    message: 'Empty file provided',
  },
  MAX_FILE_SIZE_REACHED: {
    error_code: 5,
    message: `Max File Size Reached. Max Allowed: ${MAX_FILE_SIZE_MB_FOR_USERS_UPLOAD_FOM_CSV}MB`,
  },
  INVALID_FILE_TYPE: {
    error_code: 6,
    message: 'Invalid file type',
  },
  DUPLICATE_EMAIL_IN_USERS_CSV: {
    error_code: 7,
    message: 'Duplicate email address in users csv',
  },
  DUPLICATE_EMPLOYEE_ID_IN_USERS_CSV: {
    error_code: 38,
    message: 'Duplicate employee id in users csv',
  },
  NO_FILE_PROVIDED: {
    error_code: 43,
    message: 'No file provided',
  },
});
