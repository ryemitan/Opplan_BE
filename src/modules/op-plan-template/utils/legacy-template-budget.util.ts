import { randomUUID } from 'node:crypto';
import { DEFAULT_BUDGET_SPEC } from '@modules/operation-plan/utils/default-budget-tree.util';
import {
  TemplateBudgetCategory,
  TemplateBudgetField,
  TemplateBudgetGroup,
} from '@modules/op-plan-template/types/template-budget.type';

/**
 * The budget blueprint for the **migration-seeded** templates (AOP-7081) — the
 * legacy OP-plan structure, values stripped.
 *
 * Not to be confused with `buildDefaultTemplateBudget()`, which builds the
 * product's clean starting structure (AOP-1511 AC #5, twelve Operating
 * Expenditure groups) for a Budget element an admin **adds** to a template.
 * That one stays the default-structure endpoint's answer; it is the wrong shape
 * for a migrated template.
 *
 * AOP-1511's Migration section is what governs the migrated templates: for the
 * 2024–2026 planning years the legacy two-category budget becomes three
 * (Revenue, Operating Expenditure, Capital Expenditure) and "the fields within
 * these categories will remain unchanged". So a migrated template has to
 * reproduce `DEFAULT_BUDGET_SPEC` — the same spec the OP-plan creation seed and
 * the budget migration DCR build from, which is what every 2024–2026 plan
 * actually carries.
 *
 * Read straight from that spec rather than restating its ~40 labels here, so the
 * templates cannot drift from the plans they are supposed to match. The spec's
 * migration-only `legacyPath` / `legacyUidPath` are dropped: a template has no
 * legacy document to read values or inherit uids from.
 */

const buildField = (
  spec: { label: string },
  order: number,
): TemplateBudgetField => ({
  uid: randomUUID(),
  label: spec.label,
  order,
});

const buildGroup = (
  spec: { label: string; fields: { label: string }[] },
  order: number,
): TemplateBudgetGroup => ({
  uid: randomUUID(),
  label: spec.label,
  order,
  fields: spec.fields.map(buildField),
  // The legacy structure is only two levels deep — no sub-groups.
  groups: [],
});

/**
 * Builds the legacy budget categories with fresh uids and contiguous 0-based
 * `order` at every level. Every call mints new uids, so each seeded template
 * gets its own identities.
 */
export const buildLegacyTemplateBudget = (): TemplateBudgetCategory[] =>
  DEFAULT_BUDGET_SPEC.map((spec, order) => ({
    uid: randomUUID(),
    kind: spec.kind,
    label: spec.label,
    order,
    fields: spec.fields.map(buildField),
    groups: spec.groups.map(buildGroup),
  }));
