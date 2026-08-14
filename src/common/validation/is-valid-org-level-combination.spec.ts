import { isValidOrgLevelCombination } from './is-valid-org-level-combination';
import { EOrganizationalLevel } from '../enums/organizational-level.enum';

/**
 * AOP-1234 Phase 5 — the org-level combination rule for Create Tier. Valid
 * sets: Cluster alone; Division and/or Standalone Department; Reporting
 * Department alone; Unit alone. Everything else is rejected (275).
 */
describe('isValidOrgLevelCombination', () => {
  it('accepts each valid combination', () => {
    const valid: EOrganizationalLevel[][] = [
      [EOrganizationalLevel.CLUSTER],
      [EOrganizationalLevel.DIVISION],
      [EOrganizationalLevel.STANDALONE_DEPARTMENT],
      [
        EOrganizationalLevel.DIVISION,
        EOrganizationalLevel.STANDALONE_DEPARTMENT,
      ],
      [
        EOrganizationalLevel.STANDALONE_DEPARTMENT,
        EOrganizationalLevel.DIVISION,
      ],
      [EOrganizationalLevel.REPORTING_DEPARTMENT],
      [EOrganizationalLevel.UNIT],
    ];
    for (const combo of valid) {
      expect(isValidOrgLevelCombination(combo)).toBe(true);
    }
  });

  it('rejects invalid org-level combinations', () => {
    const invalid: EOrganizationalLevel[][] = [
      [], // empty
      [EOrganizationalLevel.CLUSTER, EOrganizationalLevel.DIVISION], // cluster mixed
      [
        EOrganizationalLevel.DIVISION,
        EOrganizationalLevel.REPORTING_DEPARTMENT,
      ], // cross-group
      [EOrganizationalLevel.DIVISION, EOrganizationalLevel.UNIT], // unit mixed
      [
        EOrganizationalLevel.STANDALONE_DEPARTMENT,
        EOrganizationalLevel.REPORTING_DEPARTMENT,
      ], // standalone + reporting
      [EOrganizationalLevel.CLUSTER, EOrganizationalLevel.UNIT], // two singletons
    ];
    for (const combo of invalid) {
      expect(isValidOrgLevelCombination(combo)).toBe(false);
    }
  });

  it('rejects a set containing duplicates', () => {
    expect(
      isValidOrgLevelCombination([
        EOrganizationalLevel.DIVISION,
        EOrganizationalLevel.DIVISION,
      ]),
    ).toBe(false);
  });
});
