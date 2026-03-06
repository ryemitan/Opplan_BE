import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY = {
  GENERAL_SECTION_MISSING_FIELDS: {
    error_code: 110,
    message: 'General section: Some mandatory fields are missing.',
  },
  GENERAL_SECTION_OP_ENTITY_NOT_FOUND: {
    error_code: 111,
    message:
      'Operation plan entity type is not valid. Must be either Department or Division.',
  },
  SECTION_1_NOT_FOUND: {
    error_code: 112,
    message: 'Section 1 not found',
  },
  SECTION_1_CONTENT_NOT_VALID: {
    error_code: 113,
    message:
      'Section 1 must have at least 1 subsection with name and 1 non-empty description',
  },
  SECTION_2_NOT_FOUND: {
    error_code: 114,
    message: 'Section 2 not found',
  },
  SECTION_2_CONTENT_NOT_VALID: {
    error_code: 115,
    message:
      'Section 2 must have at least 1 subsection with name and 1 non-empty description',
  },
  SECTION_2_ONLY_FOR_SUBSIDIARIES: {
    error_code: 163,
    message: 'Subsidiary operation plans should have Section 2 only',
  },
  SECTION_2_REQUIRED_FOR_SUBSIDIARY_WITH_WORK_PROGRAM: {
    error_code: 168,
    message:
      'Section 2 must have content for subsidiaries contributing to work programs',
  },
  SECTION_3_NOT_FOUND: {
    error_code: 116,
    message: 'Section 3 not found',
  },
  SECTION_3_TABLE_DATA_NOT_VALID: {
    error_code: 117,
    message:
      'Section 3 must have at least 1 row with Key Process name in the Key Processes table',
  },
  SECTION_4_NOT_FOUND: {
    error_code: 118,
    message: 'Section 4 not found',
  },
  SECTION_4_ENTITIES_NOT_FOUND: {
    error_code: 119,
    message: 'Section 4 must have at least 1 entity',
  },
  SECTION_4_ACTIVITY_NOT_FOUND: {
    error_code: 120,
    message:
      'Section 4 must have at least 1 Key activity with at least 1 Activity inside',
  },
  SECTION_4_BUDGET_NOT_VALID: {
    error_code: 121,
    message:
      'Section 4: Budget mismatch detected with child entities. Please adjust the budget',
  },
  SECTION_4_MISSING_FIELDS: {
    error_code: 122,
    message:
      'Section 4: Some mandatory fields are missing in the entities. Please check the entities',
  },
  SECTION_5_NOT_FOUND: {
    error_code: 123,
    message: 'Section 5 not found',
  },
  SECTION_5_MANPOWER_NOT_FOUND: {
    error_code: 124,
    message: 'Section 5 must have at least 1 manpower entry',
  },
  SECTION_6_NOT_FOUND: {
    error_code: 125,
    message: 'Section 6 not found',
  },
  SECTION_7_NOT_FOUND: {
    error_code: 126,
    message: 'Section 7 not found',
  },
  SECTION_7_TABLE_DATA_NOT_VALID: {
    error_code: 127,
    message:
      'Section 7 must have at least 1 row with risks and mitigants filled',
  },
} as const satisfies IErrorVocabulary;
