import { IUserErrorVocabulary } from '@common/interfaces/error.interface';

export const USER_ERROR_VOCABULARY: IUserErrorVocabulary = Object.freeze({
  USER_NOT_FOUND: {
    error_code: 8,
    message: 'User not found',
  },
  EMAIL_ALREADY_EXISTS: {
    error_code: 16,
    message: 'User with such email already exists',
  },
  EMPLOYEE_ID_ALREADY_EXISTS: {
    error_code: 17,
    message: 'User with such employee ID already exists',
  },
});
