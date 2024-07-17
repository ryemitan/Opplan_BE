import { IUserErrorVocabulary } from '@common/interfaces/error.interface';

export const USER_ERROR_VOCABULARY: IUserErrorVocabulary = Object.freeze({
  USER_NOT_FOUND: {
    error_code: 8,
    message: 'User not found',
  },
});
