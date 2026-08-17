import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

/**
 * Template-side (blueprint) budget structure — the values-less counterpart of
 * the OP-plan `IBudgetTree` (`operation-plan/interfaces/budget-tree.interface.ts`).
 * A template defines the categories/groups/fields; the OP plan (built from the
 * template, later ticket) carries the entered `value`s.
 *
 * Nesting is capped at **category → group → sub-group → fields** (product-
 * confirmed) — a sub-group has no further groups, which the types enforce
 * structurally (`TemplateBudgetSubGroup` has no `groups`).
 *
 * Every field is a currency input (no field-type variety), so a blueprint field
 * carries only identity + label + order. `order` is contiguous within its
 * sibling list.
 */

/**
 * A department or division a Revenue category is hidden for. Both are addressed
 * by type *and* id: they live in separate tables with independent id sequences,
 * so an id on its own would match the same-numbered row of the other type.
 */
export type TemplateBudgetVisibilityEntity = {
  id: number;
  type: EOperationPlanEntityType.DEPARTMENT | EOperationPlanEntityType.DIVISION;
};

/** A leaf line item (always currency); no value on the template. */
export type TemplateBudgetField = {
  uid: string;
  label: string;
  order: number;
};

/** A sub-group (level 2) — the deepest container; holds fields only. */
export type TemplateBudgetSubGroup = {
  uid: string;
  label: string;
  order: number;
  fields: TemplateBudgetField[];
};

/** A group (level 1) inside a category — may hold fields and/or sub-groups. */
export type TemplateBudgetGroup = {
  uid: string;
  label: string;
  order: number;
  fields: TemplateBudgetField[];
  groups: TemplateBudgetSubGroup[];
};

/**
 * A top-level category. Categories are **dynamic** — the admin can add, rename,
 * reorder and delete them — except for a single **Capital Expenditure**
 * category which is fixed and always present. `kind` is the semantic type:
 * `REVENUE` or `EXPENDITURE` (many of each allowed), plus the one
 * `CAPITAL_EXPENDITURE`. `label` is user-editable (renamable). `order` is
 * contiguous within the category list (0-based). `hiddenForEntities` is
 * Revenue-only — the departments/divisions a Revenue category (and, by
 * consequence, the derived Net Income/Loss) is hidden for; resolved at OP-plan
 * creation.
 */
export type TemplateBudgetCategory = {
  uid: string;
  kind: EBudgetCategoryKind;
  label: string;
  order: number;
  fields: TemplateBudgetField[];
  groups: TemplateBudgetGroup[];
  hiddenForEntities?: TemplateBudgetVisibilityEntity[];
};
