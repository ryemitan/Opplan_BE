import { EAssessmentLevelIdObjective } from '@common/enums/assessment-level.enum';

export type TRetireDisabledReason =
  | 'active'
  | 'active_children'
  | 'never_used'
  | null;

export type TObjectiveOpUsageFlags = {
  isUsedInActiveOp: boolean;
  isUsedInPastOp: boolean;
  showRetireInfoIcon: boolean;
  canRetire: boolean;
  retireDisabledReason: TRetireDisabledReason;
};

export type TChildRetirementSummary = {
  hasChildren: boolean;
  hasActiveChildren: boolean;
};

export const DEFAULT_CHILD_RETIREMENT_SUMMARY: TChildRetirementSummary = {
  hasChildren: false,
  hasActiveChildren: false,
};

export type TOpPlanUsageSnapshot = {
  year: number;
  isArchived?: boolean;
};

export enum EOpPlanUsageCategory {
  ACTIVE = 'active',
  PAST = 'past',
  ARCHIVED = 'archived',
}

export function classifyOpPlanUsage(
  opPlan: TOpPlanUsageSnapshot,
  currentYear: number = new Date().getFullYear(),
): EOpPlanUsageCategory {
  if (opPlan.isArchived === true) {
    return EOpPlanUsageCategory.ARCHIVED;
  }

  if (opPlan.year >= currentYear) {
    return EOpPlanUsageCategory.ACTIVE;
  }

  return EOpPlanUsageCategory.PAST;
}

export function deriveObjectiveOpUsageFlags(
  opPlans: TOpPlanUsageSnapshot[],
  currentYear: number = new Date().getFullYear(),
): TObjectiveOpUsageFlags {
  if (!opPlans.length) {
    return {
      isUsedInActiveOp: false,
      isUsedInPastOp: false,
      showRetireInfoIcon: false,
      canRetire: false,
      retireDisabledReason: 'never_used',
    };
  }

  const categories = opPlans.map((op) => classifyOpPlanUsage(op, currentYear));
  const isUsedInActiveOp = categories.includes(EOpPlanUsageCategory.ACTIVE);
  const isUsedInPastOp =
    categories.includes(EOpPlanUsageCategory.PAST) ||
    categories.includes(EOpPlanUsageCategory.ARCHIVED);

  const canRetire = isUsedInPastOp && !isUsedInActiveOp;

  return {
    isUsedInActiveOp,
    isUsedInPastOp,
    showRetireInfoIcon: canRetire,
    canRetire,
    retireDisabledReason: isUsedInActiveOp
      ? 'active'
      : canRetire
        ? null
        : 'never_used',
  };
}

export function deriveObjectiveRetireEligibility(params: {
  tierId: EAssessmentLevelIdObjective;
  opFlags: TObjectiveOpUsageFlags;
  childSummary?: TChildRetirementSummary;
}): TObjectiveOpUsageFlags {
  const {
    tierId,
    opFlags,
    childSummary = DEFAULT_CHILD_RETIREMENT_SUMMARY,
  } = params;

  if (tierId === EAssessmentLevelIdObjective.TIER_1) {
    const canRetire =
      childSummary.hasChildren && !childSummary.hasActiveChildren;
    const retireDisabledReason: TRetireDisabledReason =
      childSummary.hasActiveChildren
        ? 'active_children'
        : !childSummary.hasChildren
          ? 'never_used'
          : null;

    return {
      isUsedInActiveOp: opFlags.isUsedInActiveOp,
      isUsedInPastOp: opFlags.isUsedInPastOp,
      showRetireInfoIcon: canRetire,
      canRetire,
      retireDisabledReason,
    };
  }

  if (tierId === EAssessmentLevelIdObjective.TIER_2) {
    if (opFlags.isUsedInActiveOp) {
      return {
        ...opFlags,
        showRetireInfoIcon: false,
        canRetire: false,
        retireDisabledReason: 'active',
      };
    }

    if (childSummary.hasActiveChildren) {
      return {
        ...opFlags,
        showRetireInfoIcon: false,
        canRetire: false,
        retireDisabledReason: 'active_children',
      };
    }

    const canRetire = opFlags.isUsedInPastOp;
    return {
      ...opFlags,
      showRetireInfoIcon: canRetire,
      canRetire,
      retireDisabledReason: canRetire ? null : 'never_used',
    };
  }

  return opFlags;
}

export function buildObjectiveOpUsageFlagsMap(
  objectiveToOpPlanIds: Map<number, string[]>,
  opPlansById: Map<string, TOpPlanUsageSnapshot>,
  currentYear: number = new Date().getFullYear(),
): Map<number, TObjectiveOpUsageFlags> {
  const result = new Map<number, TObjectiveOpUsageFlags>();

  for (const [objectiveId, opIds] of objectiveToOpPlanIds) {
    const snapshots = opIds
      .map((opId) => opPlansById.get(opId))
      .filter((snapshot): snapshot is TOpPlanUsageSnapshot => !!snapshot);

    result.set(
      objectiveId,
      deriveObjectiveOpUsageFlags(snapshots, currentYear),
    );
  }

  return result;
}

export const EMPTY_OBJECTIVE_OP_USAGE_FLAGS: TObjectiveOpUsageFlags = {
  isUsedInActiveOp: false,
  isUsedInPastOp: false,
  showRetireInfoIcon: false,
  canRetire: false,
  retireDisabledReason: 'never_used',
};
