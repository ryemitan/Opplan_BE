/**
 * Shared MongoDB aggregation fragments for `collectDashboardData`.
 *
 * budgetData.expenditure may contain a sibling `uid: '<uuid>'` string added by
 * assignUidsToBudgetData (see section-uids.util.ts). The outer $filter excludes
 * it so the inner $objectToArray never sees a string. The inner $filter excludes
 * the per-cell uid so it does not flow into $sum below. Note: $sum silently
 * ignores non-numeric values, so the inner filter is defense-in-depth.
 */
export const dashboardAllExpendituresExpression = {
  $filter: {
    input: { $objectToArray: '$sections.section7.budgetData.expenditure' },
    as: 'e',
    cond: { $ne: ['$$e.k', 'uid'] },
  },
};

export const dashboardExpenditureInnerValuesExpression = {
  $map: {
    input: {
      $filter: {
        input: { $objectToArray: '$$this.v' },
        as: 'i',
        cond: { $ne: ['$$i.k', 'uid'] },
      },
    },
    as: 'item',
    in: '$$item.v',
  },
};

export const dashboardAllValuesExpression = {
  $reduce: {
    input: '$allExpenditures',
    initialValue: [],
    in: {
      $concatArrays: ['$$value', dashboardExpenditureInnerValuesExpression],
    },
  },
};
