/**
 * The fixed role of a top-level budget category. Exactly these three exist in a
 * budget element, in this display order, and cannot be renamed/reordered/deleted.
 * Net Income/Loss is rendered between OPERATING_EXPENDITURE and CAPITAL_EXPENDITURE
 * but is derived (not stored), so it has no kind of its own.
 *
 * This is the ONLY semantic marker the backend reads on the budget tree — it
 * distinguishes Operating from Capital expenditure (needed for `total_expenses`,
 * Net Income, and the activity-budget validation). See
 * `modules/operation-plan/interfaces/budget-tree.interface.ts`.
 */
export enum EBudgetCategoryKind {
  REVENUE = 'revenue',
  OPERATING_EXPENDITURE = 'operating_expenditure',
  CAPITAL_EXPENDITURE = 'capital_expenditure',
}
