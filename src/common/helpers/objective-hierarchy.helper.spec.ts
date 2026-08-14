import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';
import {
  isValidOrgEntityShapeForRung,
  orgLevelsToRung,
  parentMustBeInOwnDivision,
  parentRungFor,
} from '@common/helpers/objective-hierarchy.helper';

describe('objective-hierarchy.helper', () => {
  describe('orgLevelsToRung', () => {
    it('maps each valid org-level set to its rung', () => {
      // The six sets the design admits, incl. the Unit-only (non-objective) one.
      expect(orgLevelsToRung([EOrganizationalLevel.CLUSTER])).toBe(
        EObjectiveRung.CLUSTER,
      );
      expect(orgLevelsToRung([EOrganizationalLevel.DIVISION])).toBe(
        EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      );
      expect(
        orgLevelsToRung([EOrganizationalLevel.STANDALONE_DEPARTMENT]),
      ).toBe(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
      expect(
        orgLevelsToRung([
          EOrganizationalLevel.DIVISION,
          EOrganizationalLevel.STANDALONE_DEPARTMENT,
        ]),
      ).toBe(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
      expect(orgLevelsToRung([EOrganizationalLevel.REPORTING_DEPARTMENT])).toBe(
        EObjectiveRung.REPORTING_DEPARTMENT,
      );
      expect(orgLevelsToRung([EOrganizationalLevel.UNIT])).toBeNull();
    });

    it('treats division and standalone department as one rung', () => {
      const division = orgLevelsToRung([EOrganizationalLevel.DIVISION]);
      const standalone = orgLevelsToRung([
        EOrganizationalLevel.STANDALONE_DEPARTMENT,
      ]);
      const both = orgLevelsToRung([
        EOrganizationalLevel.DIVISION,
        EOrganizationalLevel.STANDALONE_DEPARTMENT,
      ]);

      expect(division).toBe(standalone);
      expect(both).toBe(division);
    });

    it('returns null for an empty or missing level set', () => {
      expect(orgLevelsToRung([])).toBeNull();
      expect(
        orgLevelsToRung(undefined as unknown as EOrganizationalLevel[]),
      ).toBeNull();
    });

    /**
     * Fail-closed on data that violates the design's combination rules. Picking
     * one of the candidate rungs would hand invalid data the *more permissive*
     * hierarchy — e.g. `{division, reporting_department}` resolved to the
     * Division rung could parent straight to a Cluster objective, skipping the
     * own-division constraint the Reporting-Department rung imposes.
     */
    it('returns null when a level set spans more than one rung', () => {
      expect(
        orgLevelsToRung([
          EOrganizationalLevel.DIVISION,
          EOrganizationalLevel.REPORTING_DEPARTMENT,
        ]),
      ).toBeNull();
      expect(
        orgLevelsToRung([
          EOrganizationalLevel.CLUSTER,
          EOrganizationalLevel.REPORTING_DEPARTMENT,
        ]),
      ).toBeNull();
    });

    it('ignores Unit when combined with a single objective-usable rung', () => {
      // Unit contributes no rung, so it cannot by itself make a set ambiguous.
      expect(
        orgLevelsToRung([
          EOrganizationalLevel.UNIT,
          EOrganizationalLevel.REPORTING_DEPARTMENT,
        ]),
      ).toBe(EObjectiveRung.REPORTING_DEPARTMENT);
    });

    it('is not derived from tier ids — rungs stay dense and ordered', () => {
      // Guards the whole point of the helper: the ladder is 1..3 regardless of
      // what primary keys the underlying tiers happen to carry.
      expect(EObjectiveRung.CLUSTER).toBeLessThan(
        EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      );
      expect(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT).toBeLessThan(
        EObjectiveRung.REPORTING_DEPARTMENT,
      );
    });
  });

  describe('parentRungFor', () => {
    it('resolves the required parent rung per rung', () => {
      expect(parentRungFor(EObjectiveRung.CLUSTER)).toBeNull();
      expect(
        parentRungFor(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT),
      ).toBe(EObjectiveRung.CLUSTER);
      expect(parentRungFor(EObjectiveRung.REPORTING_DEPARTMENT)).toBe(
        EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
      );
    });

    it('covers every rung, so no rung silently lacks a parent rule', () => {
      const rungs = Object.values(EObjectiveRung).filter(
        (value): value is EObjectiveRung => typeof value === 'number',
      );

      for (const rung of rungs) {
        const parent = parentRungFor(rung);
        // Only the top rung may have no parent; every other rung must resolve
        // to the rung directly above it.
        if (rung === EObjectiveRung.CLUSTER) {
          expect(parent).toBeNull();
        } else {
          expect(parent).toBe(rung - 1);
        }
      }
    });
  });

  describe('isValidOrgEntityShapeForRung', () => {
    it('requires exactly one of divisionId or departmentId', () => {
      const rung = EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT;

      expect(isValidOrgEntityShapeForRung(rung, true, false)).toBe(true);
      expect(isValidOrgEntityShapeForRung(rung, false, true)).toBe(true);
      // Both — ambiguous, the old IsTier2Valid rejection.
      expect(isValidOrgEntityShapeForRung(rung, true, true)).toBe(false);
      // Neither — nothing to attach the objective to.
      expect(isValidOrgEntityShapeForRung(rung, false, false)).toBe(false);
    });

    it('requires neither org entity at the Cluster rung', () => {
      const rung = EObjectiveRung.CLUSTER;

      expect(isValidOrgEntityShapeForRung(rung, false, false)).toBe(true);
      expect(isValidOrgEntityShapeForRung(rung, true, false)).toBe(false);
      expect(isValidOrgEntityShapeForRung(rung, false, true)).toBe(false);
    });

    it('requires a department alone at the Reporting-Department rung', () => {
      const rung = EObjectiveRung.REPORTING_DEPARTMENT;

      expect(isValidOrgEntityShapeForRung(rung, false, true)).toBe(true);
      expect(isValidOrgEntityShapeForRung(rung, true, true)).toBe(false);
      expect(isValidOrgEntityShapeForRung(rung, true, false)).toBe(false);
      expect(isValidOrgEntityShapeForRung(rung, false, false)).toBe(false);
    });
  });

  describe('parentMustBeInOwnDivision', () => {
    it('applies only at the Reporting-Department rung', () => {
      expect(
        parentMustBeInOwnDivision(EObjectiveRung.REPORTING_DEPARTMENT),
      ).toBe(true);
      expect(parentMustBeInOwnDivision(EObjectiveRung.CLUSTER)).toBe(false);
      expect(
        parentMustBeInOwnDivision(
          EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
        ),
      ).toBe(false);
    });
  });
});
