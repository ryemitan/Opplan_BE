import {
  dashboardAllExpendituresExpression,
  dashboardAllValuesExpression,
} from './dashboard-expenditure-aggregation.util';
import { EBudgetCategoryKind } from '../../../common/enums/budget-category-kind.enum';

describe('dashboard-expenditure-aggregation.util', () => {
  it('selects only the expenditure categories (Operating + Capital), null-safe', () => {
    expect(dashboardAllExpendituresExpression).toEqual({
      $filter: {
        // resolved by presence over the whole section map (location-independent)
        input: {
          $reduce: {
            input: { $ifNull: [{ $objectToArray: '$sections' }, []] },
            initialValue: [],
            in: {
              $concatArrays: [
                '$$value',
                { $ifNull: ['$$this.v.budgetData.categories', []] },
              ],
            },
          },
        },
        as: 'c',
        cond: {
          $in: [
            '$$c.kind',
            [
              EBudgetCategoryKind.OPERATING_EXPENDITURE,
              EBudgetCategoryKind.CAPITAL_EXPENDITURE,
            ],
          ],
        },
      },
    });
  });

  it('does not hardcode the budget section key (works for dynamic plans)', () => {
    expect(JSON.stringify(dashboardAllExpendituresExpression)).not.toContain(
      'section7',
    );
  });

  it('never selects the Revenue category', () => {
    const kinds = (dashboardAllExpendituresExpression.$filter.cond as any)
      .$in[1];
    expect(kinds).not.toContain(EBudgetCategoryKind.REVENUE);
  });

  it('flattens field values across category, group and sub-group depth', () => {
    // reduces over the filtered categories
    expect(dashboardAllValuesExpression.$reduce.input).toBe('$allExpenditures');
    expect(dashboardAllValuesExpression.$reduce.initialValue).toEqual([]);

    const concat = (dashboardAllValuesExpression.$reduce.in as any)
      .$concatArrays;
    // [ accumulator, category.fields values, group/sub-group values ]
    expect(concat[0]).toBe('$$value');
    expect(concat[1]).toEqual({
      $map: {
        input: { $ifNull: ['$$this.fields', []] },
        as: 'f',
        in: '$$f.value',
      },
    });

    // The nested reduce descends one more level (group → sub-group).
    const groupReduce = concat[2].$reduce;
    expect(groupReduce.input).toEqual({ $ifNull: ['$$this.groups', []] });
    const subConcat = groupReduce.in.$concatArrays;
    expect(subConcat[1]).toEqual({
      $map: {
        input: { $ifNull: ['$$this.fields', []] },
        as: 'f',
        in: '$$f.value',
      },
    });
    expect(subConcat[2].$reduce.input).toEqual({
      $ifNull: ['$$this.groups', []],
    });
  });
});
