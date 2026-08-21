import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';
import {
  carriesObjectives,
  isValidOrgEntityShapeForRung,
  layerToRung,
  parentMustBeInOwnDivision,
  parentRungFor,
} from '@common/helpers/objective-hierarchy.helper';

describe('objective-hierarchy.helper', () => {
  describe('layerToRung', () => {
    it('maps each organizational layer to its rung', () => {
      expect(layerToRung(EOrganizationalLayer.EXECUTIVE_ENTERPRISE)).toBe(
        EObjectiveRung.CLUSTER,
      );
      expect(
        layerToRung(EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE),
      ).toBe(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
      expect(layerToRung(EOrganizationalLayer.FUNCTION_REPORTING_TO_L1)).toBe(
        EObjectiveRung.REPORTING_DEPARTMENT,
      );
    });

    /**
     * Individual Contributor is OP-authoring-only. Returning `null` rather than a
     * rung is what keeps such a tier out of the objective hierarchy and out of
     * the Objective Tier dropdown (AC-3.1).
     */
    it('returns null for Individual Contributor', () => {
      expect(
        layerToRung(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR),
      ).toBeNull();
    });

    it('fails closed on a missing or unrecognised layer', () => {
      expect(layerToRung(null)).toBeNull();
      expect(layerToRung(undefined)).toBeNull();
      expect(
        layerToRung('not_a_layer' as unknown as EOrganizationalLayer),
      ).toBeNull();
    });

    /**
     * The L1 layer absorbed the former `{division, standalone_department}` set.
     * Both org levels always shared this one rung, which is what made collapsing
     * them into a single layer (AOP-6914) behaviour-preserving.
     */
    it('maps the L1 layer to the shared division/standalone-department rung', () => {
      expect(
        layerToRung(EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE),
      ).toBe(EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT);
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

  describe('carriesObjectives', () => {
    it('is true for every layer that maps to a rung', () => {
      expect(carriesObjectives(EOrganizationalLayer.EXECUTIVE_ENTERPRISE)).toBe(
        true,
      );
      expect(
        carriesObjectives(EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE),
      ).toBe(true);
      expect(
        carriesObjectives(EOrganizationalLayer.FUNCTION_REPORTING_TO_L1),
      ).toBe(true);
    });

    it('is false for Individual Contributor and for a missing layer', () => {
      expect(
        carriesObjectives(EOrganizationalLayer.INDIVIDUAL_CONTRIBUTOR),
      ).toBe(false);
      expect(carriesObjectives(null)).toBe(false);
      expect(carriesObjectives(undefined)).toBe(false);
    });

    /**
     * Pins the "defined as maps-to-a-rung" contract: the two helpers must agree
     * for every layer, so a future layer added without a rung is
     * non-objective-usable by construction rather than silently usable.
     */
    it('agrees with layerToRung for every layer', () => {
      for (const layer of Object.values(EOrganizationalLayer)) {
        expect(carriesObjectives(layer)).toBe(layerToRung(layer) !== null);
      }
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
