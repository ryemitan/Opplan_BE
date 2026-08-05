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
  // ── Publish (AOP-567) ──────────────────────────────────────────────────────
  TEMPLATE_ALREADY_PUBLISHED: {
    error_code: 235,
    message: 'This template is already published.',
  },
  TEMPLATE_TITLE_FORMAT_REQUIRED: {
    error_code: 236,
    message: 'Please define the OP Plan Name Format before publishing.',
  },
  TEMPLATE_MISSING_MANDATORY_ELEMENTS: {
    error_code: 237,
    // `{elements}` is filled with the comma-separated missing element names at
    // throw time (see OpPlanTemplateService.validateTemplateForPublish); the
    // same names are also returned structured on `missingElements`.
    message:
      'This template is missing required elements: {elements}. Please add all ' +
      'mandatory elements before publishing.',
  },
  TEMPLATE_YEAR_ALREADY_PUBLISHED: {
    error_code: 238,
    message: 'A template has already been published for the selected year.',
  },
  TEMPLATE_YEAR_INVALID: {
    error_code: 239,
    message: 'The selected year is not available for publishing.',
  },
  RISKS_MITIGANTS_TABLE_ALREADY_EXISTS: {
    error_code: 240,
    message:
      'A Risks and Mitigants Table has already been added to this template.',
  },
  RISKS_MITIGANTS_TABLE_DUPLICATE_COLUMN_UID: {
    error_code: 241,
    message:
      'Risks and Mitigants Table column identifiers (uid) must be unique.',
  },
  WORK_PROGRAMMES_ALREADY_EXISTS: {
    error_code: 242,
    message: 'Work Programmes element has already been added to this template.',
  },
  SUBSIDIARY_INCOMPATIBLE_ELEMENT_VISIBLE: {
    error_code: 243,
    message:
      'OP Plan Elements, Manpower Table and Budget elements are not ' +
      'available for Subsidiary OP Plans.',
  },
  SUBSIDIARY_SECTION_REQUIRES_VISIBLE_ELEMENT: {
    error_code: 244,
    message:
      'At least one element must be visible in a section enabled for ' +
      'Subsidiaries. Disable the section toggle if you want to hide this ' +
      'section entirely.',
  },
  SUBSIDIARY_SECTION_ONLY_INCOMPATIBLE_ELEMENTS: {
    error_code: 245,
    message:
      'This section contains no elements compatible with Subsidiary OP Plans.',
  },
  // ── Unpublish (AOP-6678) ────────────────────────────────────────────────────
  // (246 is taken by NO_PUBLISHED_TEMPLATE_FOR_YEAR in the operation-plan vocab.)
  TEMPLATE_NOT_PUBLISHED: {
    error_code: 247,
    message: 'Only a published template can be unpublished.',
  },
  TEMPLATE_HAS_OP_PLANS: {
    error_code: 248,
    message:
      'This template cannot be unpublished because one or more OP Plans have ' +
      'been created based on it.',
  },
  // ── Add Field element (AOP-6768) ────────────────────────────────────────────
  ADD_FIELD_ALREADY_EXISTS: {
    error_code: 249,
    message: 'A + Add Field element has already been added to this section.',
  },
  // ── Work Programmes configurable payload (AOP-6181) ──────────────────────────
  WORK_PROGRAMMES_DUPLICATE_UID: {
    error_code: 269,
    message:
      'Work Programmes pillar, table and column identifiers (uid) must be ' +
      'unique across the element.',
  },
  WORK_PROGRAMMES_EMPTY: {
    error_code: 270,
    message:
      'At least one Pillar/Objective must be added to the Work Programmes ' +
      'element before the template can be published.',
  },
  WORK_PROGRAMMES_INCOMPLETE: {
    error_code: 271,
    message:
      'Every Work Programmes pillar must have a name and every table must ' +
      'have a label before the template can be published.',
  },
  WORK_PROGRAMMES_TOKEN_MISPLACED: {
    error_code: 272,
    message:
      'The assigned organizational entities variable can only be used inside ' +
      'a Work Programmes table label.',
  },
} as const satisfies IErrorVocabulary;
