import { IErrorVocabulary } from '@common/interfaces/error.interface';

/**
 * Domain errors for managed Tiers (AOP-1234). `error_code`s are globally
 * unique (block 273–280; current global max was 272 at authoring). Messages
 * mirror the AC tooltip copy where the AC pins it.
 */
export const TIER_ERROR_VOCABULARY = {
  TIER_NOT_FOUND: {
    error_code: 273,
    message: 'Tier not found.',
  },
  TIER_NAME_EXISTS: {
    error_code: 274,
    message:
      'A tier with this name already exists. Please use a different name.',
  },
  /**
   * @deprecated AOP-6914 made the organizational layer a single enum value, so
   * there is no combination left to reject and nothing throws this. Kept as a
   * tombstone: `error_code` values are globally unique and must never be reused.
   */
  TIER_INVALID_ORG_LEVEL_COMBINATION: {
    error_code: 275,
    message: 'The selected organizational levels cannot be combined.',
  },
  TIER_LINKED_CANNOT_EDIT: {
    error_code: 276,
    message:
      'This tier is linked to objectives or used in OP Plans and cannot be edited.',
  },
  TIER_LINKED_CANNOT_DELETE: {
    error_code: 277,
    message:
      'This tier cannot be deleted because it is linked to objectives or used in OP Plans.',
  },
  TIER_CANNOT_RETIRE: {
    error_code: 278,
    message:
      'This tier cannot be retired because it is linked to active objectives or used in active OP Plans.',
  },
  TIER_ALREADY_RETIRED: {
    error_code: 279,
    message: 'This tier is already retired.',
  },
  TIER_NOT_RETIRED: {
    error_code: 280,
    message: 'This tier is not retired.',
  },
} as const satisfies IErrorVocabulary;
