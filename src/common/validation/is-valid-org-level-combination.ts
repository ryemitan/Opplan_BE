import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';

/**
 * The organizational-level combinations a single managed Tier (AOP-1234) may
 * carry, from the AOP-1234 acceptance criteria:
 *   - Cluster alone
 *   - Division and/or Standalone Department (either, or both together)
 *   - Reporting Department alone
 *   - Unit alone
 *
 * A valid selection is a non-empty, duplicate-free set that is a subset of
 * exactly one of these groups. Enforced at the service layer so the rejection
 * surfaces the typed `TIER_INVALID_ORG_LEVEL_COMBINATION` error_code (275) —
 * the global `ValidationPipe` has no error-code exceptionFactory, so a DTO-level
 * constraint failure would only yield a generic 400.
 */
const ORG_LEVEL_COMBINATION_GROUPS: EOrganizationalLevel[][] = [
  [EOrganizationalLevel.CLUSTER],
  [EOrganizationalLevel.DIVISION, EOrganizationalLevel.STANDALONE_DEPARTMENT],
  [EOrganizationalLevel.REPORTING_DEPARTMENT],
  [EOrganizationalLevel.UNIT],
];

export function isValidOrgLevelCombination(
  levels: EOrganizationalLevel[],
): boolean {
  if (!Array.isArray(levels) || levels.length === 0) {
    return false;
  }

  // No duplicates.
  if (new Set(levels).size !== levels.length) {
    return false;
  }

  // Every level must belong to the same single group.
  const group = ORG_LEVEL_COMBINATION_GROUPS.find((g) => g.includes(levels[0]));
  if (!group) {
    return false;
  }
  return levels.every((level) => group.includes(level));
}
