import { IErrorVocabulary } from '@common/interfaces/error.interface';

/**
 * AOP-4875 — Department <-> Division conversion (archive + recreate).
 * P1 introduces the freeze guard; P3 adds the conversion-service guards;
 * P4/P5 add the endpoint/approval-gate codes here.
 */
export const ENTITY_CONVERSION_ERROR_VOCABULARY = {
  ENTITY_ARCHIVED: {
    error_code: 260,
    message: 'This entity is archived and can no longer be modified',
  },
  SOURCE_ENTITY_NOT_CONVERTIBLE: {
    error_code: 261,
    message:
      'Only a Department (not a Management Unit) can be promoted to a Division',
  },
  UNMAPPED_ROLE_ON_CONVERSION: {
    error_code: 262,
    message:
      'The entity has a role assignment that cannot be mapped automatically during conversion',
  },
  CONVERSION_FAILED: {
    error_code: 263,
    message: 'The conversion could not be completed due to an unexpected error',
  },
  CONVERSION_BLOCKED_UNAPPROVED_PLANS: {
    error_code: 264,
    message:
      'Conversion is blocked: every operation plan for the current or a future year must be Cleared, in Executive Review, or Approved first',
  },
  DIVISION_HAS_CHILD_DEPARTMENTS: {
    error_code: 265,
    message:
      'The division still has reporting departments; re-home them before converting it to a department',
  },
  INVALID_TARGET_PLACEMENT: {
    error_code: 266,
    message:
      'Exactly one of clusterId (standalone) or divisionId (reporting) must be provided, and it must reference an active entity',
  },
} as const satisfies IErrorVocabulary;
