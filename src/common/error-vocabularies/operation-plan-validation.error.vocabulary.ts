import { IErrorVocabulary } from '@common/interfaces/error.interface';

export const OPERATION_PLAN_VALIDATION_ERROR_VOCABULARY = {
  DEBUG_STOP_ERROR: {
    error_code: 150,
    message: 'Debug ok. Stop.',
  },
  GENERAL_SECTION_NOT_VALID: {
    error_code: 110,
    message: 'General section is not valid. Title and year are required.',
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
} as const satisfies IErrorVocabulary;
