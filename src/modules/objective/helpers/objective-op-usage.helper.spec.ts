import { EObjectiveRung } from '@common/enums/objective-rung.enum';
import {
  classifyOpPlanUsage,
  deriveObjectiveOpUsageFlags,
  deriveObjectiveRetireEligibility,
  buildObjectiveOpUsageFlagsMap,
  EOpPlanUsageCategory,
  TObjectiveOpUsageFlags,
} from './objective-op-usage.helper';

describe('objective-op-usage.helper', () => {
  const currentYear = 2026;

  describe('classifyOpPlanUsage', () => {
    it('classifies archived plans', () => {
      expect(
        classifyOpPlanUsage({ year: 2020, isArchived: true }, currentYear),
      ).toBe(EOpPlanUsageCategory.ARCHIVED);
    });

    it('classifies active plans', () => {
      expect(classifyOpPlanUsage({ year: 2026 }, currentYear)).toBe(
        EOpPlanUsageCategory.ACTIVE,
      );
      expect(classifyOpPlanUsage({ year: 2027 }, currentYear)).toBe(
        EOpPlanUsageCategory.ACTIVE,
      );
    });

    it('classifies previous plans', () => {
      expect(classifyOpPlanUsage({ year: 2025 }, currentYear)).toBe(
        EOpPlanUsageCategory.PAST,
      );
    });
  });

  describe('deriveObjectiveOpUsageFlags', () => {
    it('returns never_used when no OP links', () => {
      expect(deriveObjectiveOpUsageFlags([], currentYear)).toEqual({
        isUsedInActiveOp: false,
        isUsedInPastOp: false,
        showRetireInfoIcon: false,
        canRetire: false,
        retireDisabledReason: 'never_used',
      });
    });

    it('returns active disabled when used in active OP only', () => {
      expect(
        deriveObjectiveOpUsageFlags([{ year: 2026 }], currentYear),
      ).toEqual({
        isUsedInActiveOp: true,
        isUsedInPastOp: false,
        showRetireInfoIcon: false,
        canRetire: false,
        retireDisabledReason: 'active',
      });
    });

    it('allows retire when used in past OP only', () => {
      expect(
        deriveObjectiveOpUsageFlags([{ year: 2024 }], currentYear),
      ).toEqual({
        isUsedInActiveOp: false,
        isUsedInPastOp: true,
        showRetireInfoIcon: true,
        canRetire: true,
        retireDisabledReason: null,
      });
    });

    it('allows retire when archived OP only', () => {
      expect(
        deriveObjectiveOpUsageFlags(
          [{ year: 2026, isArchived: true }],
          currentYear,
        ),
      ).toEqual({
        isUsedInActiveOp: false,
        isUsedInPastOp: true,
        showRetireInfoIcon: true,
        canRetire: true,
        retireDisabledReason: null,
      });
    });

    it('disables retire when used in both active and past OP', () => {
      expect(
        deriveObjectiveOpUsageFlags(
          [{ year: 2026 }, { year: 2024 }],
          currentYear,
        ),
      ).toEqual({
        isUsedInActiveOp: true,
        isUsedInPastOp: true,
        showRetireInfoIcon: false,
        canRetire: false,
        retireDisabledReason: 'active',
      });
    });
  });

  describe('buildObjectiveOpUsageFlagsMap', () => {
    it('maps usage per objective id', () => {
      const objectiveToOpPlanIds = new Map<number, string[]>([
        [1, ['op-a']],
        [2, ['op-b', 'op-c']],
      ]);
      const opPlansById = new Map([
        ['op-a', { year: 2024 }],
        ['op-b', { year: 2026 }],
        ['op-c', { year: 2023 }],
      ]);

      const result = buildObjectiveOpUsageFlagsMap(
        objectiveToOpPlanIds,
        opPlansById,
        currentYear,
      );

      expect(result.get(1)?.canRetire).toBe(true);
      expect(result.get(2)?.retireDisabledReason).toBe('active');
    });
  });

  /**
   * AOP-6922 (BE phase 3.3). This function was previously untested, so these
   * cases both pin its behaviour and prove the tier-id -> rung swap changed
   * nothing: CLUSTER == legacy Tier 1, DIVISION_OR_STANDALONE_DEPARTMENT ==
   * legacy Tier 2, REPORTING_DEPARTMENT == legacy Tier 2.5 (falls through).
   */
  describe('deriveObjectiveRetireEligibility', () => {
    const opFlags = (
      overrides: Partial<TObjectiveOpUsageFlags> = {},
    ): TObjectiveOpUsageFlags => ({
      isUsedInActiveOp: false,
      isUsedInPastOp: true,
      showRetireInfoIcon: true,
      canRetire: true,
      retireDisabledReason: null,
      ...overrides,
    });

    describe('Cluster rung (legacy Tier 1) — driven by children, not OP usage', () => {
      it('can retire when every child is retired', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.CLUSTER,
          opFlags: opFlags({ isUsedInActiveOp: true }),
          childSummary: { hasChildren: true, hasActiveChildren: false },
        });

        // OP usage is irrelevant at this rung — children decide.
        expect(result.canRetire).toBe(true);
        expect(result.retireDisabledReason).toBeNull();
      });

      it('cannot retire while a child is active', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.CLUSTER,
          opFlags: opFlags(),
          childSummary: { hasChildren: true, hasActiveChildren: true },
        });

        expect(result.canRetire).toBe(false);
        expect(result.retireDisabledReason).toBe('active_children');
      });

      it('cannot retire when it never had children', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.CLUSTER,
          opFlags: opFlags(),
          childSummary: { hasChildren: false, hasActiveChildren: false },
        });

        expect(result.canRetire).toBe(false);
        expect(result.retireDisabledReason).toBe('never_used');
      });
    });

    describe('Division/Standalone-Department rung (legacy Tier 2)', () => {
      it('cannot retire while used in an active OP', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          opFlags: opFlags({ isUsedInActiveOp: true }),
        });

        expect(result.canRetire).toBe(false);
        expect(result.retireDisabledReason).toBe('active');
      });

      it('cannot retire while a child is active', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          opFlags: opFlags(),
          childSummary: { hasChildren: true, hasActiveChildren: true },
        });

        expect(result.canRetire).toBe(false);
        expect(result.retireDisabledReason).toBe('active_children');
      });

      it('can retire when used only in past OPs and no child is active', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          opFlags: opFlags(),
          childSummary: { hasChildren: true, hasActiveChildren: false },
        });

        expect(result.canRetire).toBe(true);
        expect(result.retireDisabledReason).toBeNull();
      });

      it('cannot retire when never used in any OP', () => {
        const result = deriveObjectiveRetireEligibility({
          rung: EObjectiveRung.DIVISION_OR_STANDALONE_DEPARTMENT,
          opFlags: opFlags({ isUsedInPastOp: false }),
        });

        expect(result.canRetire).toBe(false);
        expect(result.retireDisabledReason).toBe('never_used');
      });
    });

    describe('Reporting-Department rung (legacy Tier 2.5) and unresolvable rung', () => {
      it('passes the OP-usage flags straight through', () => {
        const flags = opFlags();

        expect(
          deriveObjectiveRetireEligibility({
            rung: EObjectiveRung.REPORTING_DEPARTMENT,
            opFlags: flags,
            // A child summary must not change the outcome at this rung.
            childSummary: { hasChildren: true, hasActiveChildren: true },
          }),
        ).toEqual(flags);
      });

      it('passes through for a null rung rather than throwing', () => {
        const flags = opFlags();

        expect(
          deriveObjectiveRetireEligibility({ rung: null, opFlags: flags }),
        ).toEqual(flags);
      });
    });
  });
});
