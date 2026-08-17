/**
 * Budget generalization (prerequisite for dynamic, template-driven OP plans).
 *
 * These types describe the **generalized budget tree** that replaces today's
 * fixed-shape `budgetData`
 * (`budget-data.schema.ts` → `revenue {interest,fees,other}` +
 *  `expenditure {capital,operating,serviceFee,general,travel}` at fixed depth).
 *
 * SCOPE OF THIS FILE: **types only, for review.** They are intentionally NOT
 * yet wired into `Section.budgetData` or the Mongoose schema, NOT migrated, and
 * NOT consumed by the dashboard summation. Those are the next PB steps
 * (Prerequisites 1 = schema, 2 = migration DCR), gated on sign-off of this shape.
 *
 * ── Shaped by the approved AC ("Add Budget Element") ─────────────────────────
 * The client-approved AC constrains the tree in ways the earlier draft did not:
 *
 *   • The top level is FIXED — exactly three categories that cannot be renamed,
 *     reordered, or deleted: **Revenue → Operating Expenditure → Capital
 *     Expenditure**. Only ONE budget element may exist per template.
 *   • **Net Income/Loss** is a SYSTEM-CALCULATED pseudo-category shown between
 *     Operating and Capital Expenditure: `Net Income/Loss = Revenue − Operating
 *     Expenditure`. It is DERIVED, never stored (no leaf, no persisted value).
 *   • Only the INSIDE of each category is dynamic — admins add/rename/reorder/
 *     delete groups, sub-groups, and fields freely.
 *   • Every field is a **currency input** — there is no field-type variety.
 *   • Each category/group/sub-group displays a **sub-total** = sum of all
 *     currency fields within it. Sub-totals are DERIVED (display only), never
 *     stored as fields.
 *
 * ── Why the semantic kind lives on the CATEGORY, not the field ───────────────
 * The earlier draft tagged each *field* `revenue | expenditure | calculated |
 * other` and let the backend ignore grouping. That cannot express the AC,
 * because the backend must tell **Operating** apart from **Capital** expenditure:
 *
 *   • Net Income/Loss = Revenue − **Operating** Expenditure  (Capital excluded)
 *   • `total_expenses` (dashboard) and the OP-plan activity-budget validation both
 *     sum **Operating + Capital** Expenditure (revenue excluded).
 *
 * Net Income needs Operating separated from Capital, and a flat `type:
 * expenditure` on every leaf loses that distinction. So the role lives on the
 * fixed top-level {@link IBudgetCategory} via {@link EBudgetCategoryKind}; groups
 * and sub-groups below it are pure display structure.
 *
 * ── How today's fixed shape maps onto the tree (1:1, value-preserving) ───────
 * The migration (Prerequisite 2, DCR) rebuilds each existing `budgetData` into
 * this tree, preserving every value:
 *   revenue.{interest,fees,other}                → Revenue category (3 fields)
 *   expenditure.capital.{vehicle,it,equipment,software}
 *                                                → Capital Expenditure (4 fields)
 *   expenditure.operating                        → Operating Expenditure
 *                                                    → "Salaries & Other Personal Expenses" group
 *   expenditure.serviceFee                       → Operating Expenditure
 *                                                    → "Professional Services Fees" group
 *   expenditure.general                          → Operating Expenditure → "General" group
 *   expenditure.travel                           → Operating Expenditure
 *                                                    → "Travel & Meetings" group
 *
 * ── total_expenses parity (the acceptance gate) ──────────────────────────────
 * Today `total_expenses` = Σ every expenditure leaf (capital + operating +
 * serviceFee + general + travel); revenue is excluded
 * (`dashboard-expenditure-aggregation.util.ts` + repository line ~466).
 * In the new model:
 *
 *     total_expenses = Σ field.value
 *                      for every field (at any depth) whose owning top-level
 *                      category.kind !== REVENUE
 *                      (i.e. every EXPENDITURE + the fixed CAPITAL_EXPENDITURE)
 *
 * Because the mapping above is value-preserving, this yields the BYTE-IDENTICAL
 * number for every 2024–2026 plan — every downstream consumer keyed on the
 * `total_expenses` column (dashboard, ex_general_metrics, Custom Reports views)
 * is untouched. This is the migration's acceptance test.
 *
 * ── Revenue visibility (template-side; resolved at creation) ─────────────────
 * The template's Revenue category carries a list of org entities for which it
 * is hidden (see {@link IBudgetCategoryDefinition.hiddenForEntities}). At
 * OP-plan creation, if the plan's entity is in that list, the Revenue category
 * is simply NOT materialized — so the OP-plan data below carries no hidden-list
 * and no "is hidden" flag; hiding Revenue also hides the derived Net Income/Loss.
 */

// The category-kind enum lives in `@common/enums` so the Mongoose schema (in
// `@common`) can share it without importing from `@modules`. Re-exported here so
// budget-tree consumers keep a single import surface.
export { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';

/**
 * A single leaf line item — always a currency input. `value` is `null` until the
 * user provides an amount.
 */
export interface IBudgetField {
  /** Stable identity; used for cross-references and idempotent uid backfill. */
  uid: string;
  /** Display label (e.g. "Interest Income", "Basic Salaries"). */
  label: string;
  /**
   * Explicit render position among its siblings (fields can be reordered on the
   * template). Persisted rather than relying on array position so reorders are
   * unambiguous end-to-end. Contiguous from 0 within each parent.
   */
  order: number;
  /** Entered amount in the plan's currency; `null` when not yet provided. */
  value: number | null;
}

/**
 * A group (or sub-group) inside a category — **display structure only**, carries
 * no financial role of its own. May hold leaf `fields` and/or nested `groups`
 * (recursion supports the AC's category → group → sub-group nesting; the model
 * itself assumes no fixed depth). Array position is its display order. Its
 * displayed sub-total is derived (Σ of all fields within, at any depth).
 */
export interface IBudgetGroup {
  /** Stable identity. */
  uid: string;
  /** Display label (e.g. "Salaries & Other Personal Expenses"). */
  label: string;
  /**
   * Explicit render position among its sibling groups (groups can be reordered
   * on the template). Contiguous from 0 within each parent. Fields and groups
   * are ordered within their own sibling lists, independently.
   */
  order: number;
  /** Direct leaf line items in this group. */
  fields: IBudgetField[];
  /** Optional nested sub-groups. */
  groups?: IBudgetGroup[];
}

/**
 * A fixed top-level category. Its {@link EBudgetCategoryKind} is what the backend
 * reads (Operating vs Capital vs Revenue); its `label` is fixed by the AC and
 * not user-editable. Fields may sit directly on the category and/or inside its
 * groups. Its displayed sub-total is derived.
 */
export interface IBudgetCategory {
  /** Stable identity. */
  uid: string;
  /** Semantic role — drives every backend computation. */
  kind: EBudgetCategoryKind;
  /** Display label. Fixed for Capital; editable (renamable) for the others. */
  label: string;
  /**
   * Render position among sibling categories (reorderable, except Capital).
   * Optional for legacy data created before categories became reorderable.
   */
  order?: number;
  /** Leaf line items placed directly on the category, outside any group. */
  fields: IBudgetField[];
  /** Groups within the category (each may nest sub-groups). */
  groups: IBudgetGroup[];
}

/**
 * The generalized budget payload stored on a plan section (the future
 * `Section.budgetData`). An object (not a bare array) so tree-level metadata —
 * a `uid`, later a currency — can be added without breaking consumers.
 *
 * Invariants (enforced by validation, not the type):
 *   • `categories` holds at most one of each {@link EBudgetCategoryKind}, in the
 *     fixed order Revenue → Operating → Capital.
 *   • Revenue may be ABSENT on a plan whose entity has it hidden (see file header).
 *   • Net Income/Loss is never present here — it is derived at read/render time.
 */
export interface IBudgetTree {
  /** Stable identity of the budget block itself (mirrors today's `BudgetData.uid`). */
  uid?: string;
  /**
   * The Budget element's admin-entered label (AOP-6968) — the heading the OP
   * builder renders above the tree. Absent when left blank, and on plans
   * materialized before the label was carried through.
   */
  label?: string;
  /** The fixed categories present on this plan (Revenue optional per visibility). */
  categories: IBudgetCategory[];
}

/**
 * ── Template-blueprint counterpart (NOT part of Prerequisites 1 & 2) ─────────
 *
 * The template stores the same tree WITHOUT values, plus admin configuration.
 * Sketched here only to show where Revenue visibility lives; it is built by the
 * "Add Budget Element" template feature, not the prerequisite schema/migration.
 *
 * A definition field is `{ uid, label }` (no `value`); a definition group mirrors
 * {@link IBudgetGroup} without values; a definition category adds:
 */
export interface IBudgetCategoryDefinition {
  uid: string;
  kind: EBudgetCategoryKind;
  label: string;
  /**
   * REVENUE only: the org entities (departments/divisions, each addressed by
   * type and id) for which the Revenue category — and, by consequence, Net
   * Income/Loss — is hidden. Consumed at OP-plan creation to decide whether to
   * materialize the Revenue category; never copied onto the OP-plan data
   * ({@link IBudgetTree}).
   */
  hiddenForEntities?: { id: number; type: string }[];
}
