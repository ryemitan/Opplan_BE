import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OP_PLAN_TEMPLATE_ERROR_VOCABULARY = {
  TEMPLATE_NAME_ALREADY_EXISTS: {
    error_code: 212,
    message:
      'A template with this name already exists. Please choose a different name.',
  },
  TEMPLATE_NOT_FOUND: {
    error_code: 213,
    message: 'Template not found.',
  },
  TEMPLATE_LOCKED_BY_ANOTHER_USER: {
    error_code: 214,
    message: 'This template is currently being edited by another user.',
  },
  TEMPLATE_IS_PUBLISHED: {
    error_code: 215,
    message:
      'Published templates cannot be edited. Please unpublish the template first.',
  },
  TEMPLATE_NOT_LOCKED_BY_USER: {
    error_code: 216,
    message: 'You do not hold the editing lock for this template.',
  },
  EDITING_SESSION_EXPIRED: {
    error_code: 217,
    message:
      'Your editing session has expired and the template is now being edited by another user. Your unsaved changes could not be saved.',
  },
  SECTION_NOT_FOUND: {
    error_code: 218,
    message: 'Section not found.',
  },
  SECTION_NAME_ALREADY_EXISTS: {
    error_code: 219,
    message:
      'A section with this name already exists in the template. Please choose a different name.',
  },
  AT_LEAST_ONE_SECTION_REQUIRED: {
    error_code: 220,
    message: 'At least one section is required.',
  },
  TABLE_LABEL_REQUIRED: {
    error_code: 221,
    message: 'Label is required.',
  },
} as const satisfies IErrorVocabulary;
