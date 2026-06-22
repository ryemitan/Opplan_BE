import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OP_PLAN_TEMPLATE_ERROR_VOCABULARY = {
  TEMPLATE_NAME_ALREADY_EXISTS: {
    error_code: 212,
    message:
      'A template with this name already exists. Please choose a different name.',
  },
} as const satisfies IErrorVocabulary;
