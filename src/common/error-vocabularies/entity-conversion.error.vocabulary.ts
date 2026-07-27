import { IErrorVocabulary } from '@common/interfaces/error.interface';

/**
 * AOP-4875 — Department <-> Division conversion (archive + recreate).
 * P1 introduces the freeze guard; P4/P5 add the conversion-guard codes here.
 */
export const ENTITY_CONVERSION_ERROR_VOCABULARY = {
  ENTITY_ARCHIVED: {
    error_code: 260,
    message: 'This entity is archived and can no longer be modified',
  },
} as const satisfies IErrorVocabulary;
