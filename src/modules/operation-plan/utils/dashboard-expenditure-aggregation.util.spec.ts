import {
  dashboardAllExpendituresExpression,
  dashboardAllValuesExpression,
  dashboardExpenditureInnerValuesExpression,
} from './dashboard-expenditure-aggregation.util';

describe('dashboard-expenditure-aggregation.util', () => {
  it('filters uid from outer expenditure $objectToArray', () => {
    expect(dashboardAllExpendituresExpression).toEqual({
      $filter: {
        input: { $objectToArray: '$sections.section7.budgetData.expenditure' },
        as: 'e',
        cond: { $ne: ['$$e.k', 'uid'] },
      },
    });
  });

  it('filters uid from inner expenditure cells before $map', () => {
    expect(dashboardExpenditureInnerValuesExpression).toEqual({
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
    });
  });

  it('builds allValues $reduce without legacy $isArray guard on $objectToArray', () => {
    expect(dashboardAllValuesExpression).toEqual({
      $reduce: {
        input: '$allExpenditures',
        initialValue: [],
        in: {
          $concatArrays: ['$$value', dashboardExpenditureInnerValuesExpression],
        },
      },
    });
    expect(JSON.stringify(dashboardAllValuesExpression)).not.toContain(
      '$isArray',
    );
  });
});
