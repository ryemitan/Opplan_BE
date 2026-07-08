import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';

/**
 * Shared MongoDB aggregation fragments for `collectDashboardData` — the
 * `total_expenses` computation over the generalized budget tree.
 *
 * The budget is a list of fixed categories (`budgetData.categories`), each with
 * a `kind`. `total_expenses` sums every currency field under the two
 * expenditure kinds (Operating + Capital), at any depth — revenue is excluded.
 * This reproduces the pre-generalization number exactly (the old
 * capital/operating/serviceFee/general/travel leaves all migrate under those two
 * categories).
 *
 * The repository composes these as it did before (unchanged call sites):
 *   { $addFields: { allExpenditures: dashboardAllExpendituresExpression } }
 *   { $addFields: { allValues:       dashboardAllValuesExpression } }   // reduces over $allExpenditures
 *   total_expenses: $sum($filter($allValues, ne null))
 *
 * ── Depth bound ──────────────────────────────────────────────────────────────
 * DocumentDB has no recursive aggregation, so the flatten below is bounded to
 * three levels: category.fields → group.fields → sub-group.fields. This covers
 * everything that can exist today (migrated legacy plans are 2 levels: Operating
 * → group → fields; Capital → fields) plus one spare level. If the template
 * builder ever allows deeper sub-group nesting, extend this (add a level) or
 * switch to a compute-in-Node total — see PREREQUISITES §PB item 5 / Open Q #3.
 */

/** Null-safe: map a `fields` array expression to its raw `value`s. */
const fieldValues = (fieldsExpr: string) => ({
  $map: { input: { $ifNull: [fieldsExpr, []] }, as: 'f', in: '$$f.value' },
});

/**
 * All budget categories, resolved by **presence** over the section map — not by
 * a fixed key. A plan has `budgetData` in at most one section (product-confirmed),
 * so this reduce yields that section's `categories` regardless of which key /
 * position holds it. Location-independent: works for legacy plans (budget at
 * `section7`) and dynamic/template plans (budget under an opaque key) alike, and
 * is a no-op-equivalent for legacy plans (only `section7` has `budgetData`).
 * Mirrors the P7 entities normalization (`section-aggregation.util.ts`).
 */
const allBudgetCategoriesExpression = {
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
};

/**
 * The expenditure-side categories — **every category that is not Revenue**
 * (i.e. all Expenditure-type categories plus the fixed Capital Expenditure).
 * Filtering by "not Revenue" (rather than an allow-list of expenditure kinds)
 * keeps `total_expenses` correct across the enum rename (operating_expenditure →
 * expenditure) and any number of admin-added expenditure categories, and
 * preserves the historical figure (Capital included). (Kept under the historical
 * export name so repository call sites are unchanged.)
 */
export const dashboardAllExpendituresExpression = {
  $filter: {
    input: allBudgetCategoriesExpression,
    as: 'c',
    cond: { $ne: ['$$c.kind', EBudgetCategoryKind.REVENUE] },
  },
};

/**
 * Sub-group field values within one category's groups (bounded to sub-group
 * depth). Placed inside the outer reduce where `$$this` is a category, so
 * `$$this.groups` is that category's groups.
 */
const groupValuesExpression = {
  $reduce: {
    input: { $ifNull: ['$$this.groups', []] }, // $$this = category
    initialValue: [],
    in: {
      $concatArrays: [
        '$$value',
        fieldValues('$$this.fields'), // $$this = group
        {
          $reduce: {
            input: { $ifNull: ['$$this.groups', []] }, // $$this = group
            initialValue: [],
            in: {
              $concatArrays: [
                '$$value',
                fieldValues('$$this.fields'), // $$this = sub-group
              ],
            },
          },
        },
      ],
    },
  },
};

/**
 * Flattens every expenditure field `value` (category-direct, group, and
 * sub-group) across `$allExpenditures` into a single array. The repository
 * `$sum`s the non-null entries for `total_expenses`.
 */
export const dashboardAllValuesExpression = {
  $reduce: {
    input: '$allExpenditures',
    initialValue: [],
    in: {
      $concatArrays: [
        '$$value',
        fieldValues('$$this.fields'), // $$this = category
        groupValuesExpression,
      ],
    },
  },
};
