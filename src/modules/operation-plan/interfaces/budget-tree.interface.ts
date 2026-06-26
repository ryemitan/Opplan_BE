/**
 * PB — Budget generalization (prerequisite for dynamic, template-driven OP plans).
 *
 * These types describe the **generalized, recursive budget tree** that will
 * replace today's fixed-shape `budgetData`
 * (`budget-data.schema.ts` → `revenue {interest,fees,other}` +
 *  `expenditure {capital,operating,serviceFee,general,travel}` at fixed depth).
 *
 * SCOPE OF THIS FILE: **types only, for review.** They are intentionally NOT
 * yet wired into `Section.budgetData` or the Mongoose schema, NOT migrated, and
 * NOT consumed by the dashboard summation. Those are the next PB steps, gated on
 * sign-off of this shape.
 *
 * ── Core idea: the role lives on the FIELD, not the group ─────────────────────
 * Every leaf field declares its own `type` (revenue / expenditure / calculated /
 * other). Groups exist purely for FE structure & display (categories,
 * sub-totals, nesting) — the backend **ignores grouping entirely** when it sums.
 * This makes the one backend computation trivial and location-independent:
 *
 *     total_expenses = Σ field.value
 *                      for every field in the tree (in any group, nested group,
 *                      or loose at top level) where
 *                      field.type === EXPENDITURE && field.value != null
 *
 * Because `calculated` is its own type, calculated read-only fields (which sum
 * other fields) are naturally **excluded** from the expenditure total — no
 * double-counting, no special-casing. `revenue` / `other` are likewise ignored
 * by the backend today (revenue net-income math is FE-only, as it is now); if BI
 * ever needs a server-side revenue total it is a trivial "sum type === revenue".
 *
 * ── How today's fixed shape maps onto the tree (1:1, value-preserving) ───────
 * The migration (next PB step) tags every existing leaf with a `type`:
 *   - revenue leaves      (interest, fees, other)              → type = revenue
 *   - all expenditure leaves (capital/operating/serviceFee/
 *       general/travel cells)                                  → type = expenditure
 * and preserves each value. Today `total_expenses` is the sum of all expenditure
 * leaves, so "sum every field of type expenditure" yields the **byte-identical**
 * number — every downstream consumer (dashboard, `ex_general_metrics`, Custom
 * Reports views, all keyed on the `total_expenses` column) is untouched.
 *
 * ── Forward-compatibility (handled in their own tasks, NOT here) ─────────────
 * - The `type` set is open — more roles can be added without reshaping anything.
 * - The planned subsidiary "exclude for subsidiary" marker is a SEPARATE boolean
 *   per field, ORTHOGONAL to `type` — not modelled here, added in its own task.
 *
 * ── Relationship to the template blueprint (AOP-1511 "Add Budget Element") ───
 * The template stores a budget *definition* of the same shape **without values**
 * (the categories/fields/types the admin configures). This file is the **OP-plan
 * data** counterpart: the same tree, carrying the user-entered `value`s.
 */

/**
 * The role a budget field plays. Drives the backend expenditure sum and the
 * frontend revenue/net-income display. Single-valued per field: a field is
 * either a typed input (revenue/expenditure/other) OR `calculated`, never both —
 * which is what keeps calculated fields out of the expenditure total.
 */
export enum EBudgetFieldType {
  REVENUE = 'revenue',
  EXPENDITURE = 'expenditure',
  /** Read-only; value is the sum of the fields named in `summedFieldUids`. */
  CALCULATED = 'calculated',
  /** General-purpose figure that rolls into no financial total. */
  OTHER = 'other',
}

/** A single leaf line item. `value` is `null` until provided. */
export interface IBudgetField {
  /** Stable identity; used for cross-references and idempotent uid backfill. */
  uid: string;
  /** Display label (e.g. "Interest", "Salaries"). */
  label: string;
  /** The field's role (see {@link EBudgetFieldType}). */
  type: EBudgetFieldType;
  /**
   * Entered amount; `null` when not yet provided. For a `CALCULATED` field this
   * holds the derived total (computed for display) — the backend never sums it.
   */
  value: number | null;
  /**
   * `CALCULATED` fields only: the uids of the fields whose values are summed
   * into this field. Ignored by the backend expenditure total.
   */
  summedFieldUids?: string[];
}

/**
 * A budget group (category) — **structure & display only**. The backend ignores
 * grouping when summing; groups carry no financial role of their own. A group
 * may hold leaf `fields` and/or nested sub-groups (recursion supports the
 * template's nesting; the data tree itself assumes no fixed depth).
 */
export interface IBudgetGroup {
  /** Stable identity. */
  uid: string;
  /** Display label (e.g. "Operating Expenditure", "Travel & Meetings"). */
  label: string;
  /** Direct leaf line items in this group. */
  fields: IBudgetField[];
  /** Optional nested sub-categories. */
  groups?: IBudgetGroup[];
}

/**
 * The generalized budget payload stored on a section (the future
 * `Section.budgetData`). An object (not a bare array) so tree-level metadata
 * — e.g. a `uid`, later a currency — can be added without breaking consumers.
 */
export interface IBudgetTree {
  /** Stable identity of the budget block itself (mirrors today's `BudgetData.uid`). */
  uid?: string;
  /** Loose fields placed directly on the budget, outside any category. */
  fields?: IBudgetField[];
  /** Categories. Display structure only — irrelevant to the backend sum. */
  groups: IBudgetGroup[];
}
