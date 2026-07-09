/**
 * The type of a top-level budget category. Admins pick `REVENUE` or `EXPENDITURE`
 * when adding a category (many of each may exist); `CAPITAL_EXPENDITURE` is the
 * single fixed category, excluded from the builder's Total Expenses / Net Income
 * calculations. This is the ONLY semantic marker the backend reads on the tree.
 *
 * Dashboard `total_expenses` (BI, historical parity) = Σ of every **non-Revenue**
 * field — i.e. all EXPENDITURE + CAPITAL_EXPENDITURE (Capital IS included).
 *
 * The former `operating_expenditure` value was folded into `EXPENDITURE` by the
 * `20260708-budget-kind-relabel` DCR; no live data or code should carry it.
 */
export enum EBudgetCategoryKind {
  REVENUE = 'revenue',
  EXPENDITURE = 'expenditure',
  CAPITAL_EXPENDITURE = 'capital_expenditure',
}
