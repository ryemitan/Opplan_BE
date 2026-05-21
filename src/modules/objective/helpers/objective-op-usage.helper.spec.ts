import {
  classifyOpPlanUsage,
  deriveObjectiveOpUsageFlags,
  buildObjectiveOpUsageFlagsMap,
  EOpPlanUsageCategory,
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
});
