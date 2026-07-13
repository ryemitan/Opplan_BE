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
  BUDGET_ALREADY_EXISTS: {
    error_code: 221,
    message: 'Budget has already been added to this template.',
  },
  BUDGET_REQUIRES_SINGLE_CAPITAL: {
    error_code: 222,
    message:
      'The Budget element must contain exactly one Capital Expenditure category.',
  },
  BUDGET_DUPLICATE_UID: {
    error_code: 223,
    message: 'Budget element identifiers (uid) must be unique.',
  },
  // Publish-time minimums (messages TBD with designer).
  BUDGET_CATEGORY_REQUIRES_CONTENT: {
    error_code: 224,
    message: 'Each budget category must contain at least one field or group.',
  },
  BUDGET_GROUP_REQUIRES_CONTENT: {
    error_code: 225,
    message: 'Each budget group must contain at least one field or sub-group.',
  },
  BUDGET_INVALID_CATEGORY_TYPE: {
    error_code: 226,
    message:
      'Budget categories must be of type Revenue, Expenditure, or Capital ' +
      'Expenditure.',
  },
  BUDGET_HIDDEN_ONLY_ON_REVENUE: {
    error_code: 227,
    message: 'Revenue visibility can only be configured on a Revenue category.',
  },
  TABLE_LABEL_REQUIRED: {
    error_code: 228,
    message: 'Label is required.',
  },
  KEY_PROCESSES_TABLE_ALREADY_EXISTS: {
    error_code: 229,
    message: 'A Key Processes Table has already been added to this template.',
  },
  KEY_PROCESSES_DUPLICATE_COLUMN_UID: {
    error_code: 230,
    message: 'Key Processes Table column identifiers (uid) must be unique.',
  },
  OP_PLAN_ELEMENTS_ALREADY_EXISTS: {
    error_code: 231,
    message: 'OP Plan Element has already been added to this template.',
  },
  MANPOWER_TABLE_ALREADY_EXISTS: {
    error_code: 232,
    message: 'A Manpower Table has already been added to this template.',
  },
  MANPOWER_TABLE_DUPLICATE_COLUMN_UID: {
    error_code: 233,
    message: 'Manpower Table column identifiers (uid) must be unique.',
  },
  TABLE_DUPLICATE_COLUMN_UID: {
    error_code: 234,
    message: 'Table column identifiers (uid) must be unique.',
  },
  RISKS_MITIGANTS_TABLE_ALREADY_EXISTS: {
    error_code: 235,
    message:
      'A Risks and Mitigants Table has already been added to this template.',
  },
  RISKS_MITIGANTS_TABLE_DUPLICATE_COLUMN_UID: {
    error_code: 236,
    message:
      'Risks and Mitigants Table column identifiers (uid) must be unique.',
  },
  WORK_PROGRAMMES_ALREADY_EXISTS: {
    error_code: 237,
    message: 'Work Programmes element has already been added to this template.',
  },
} as const satisfies IErrorVocabulary;
