import { randomUUID } from 'node:crypto';

import {
  IBudgetCategory,
  IBudgetField,
  IBudgetGroup,
  IBudgetTree,
} from '@modules/operation-plan/interfaces/budget-tree.interface';
import {
  TemplateBudgetCategory,
  TemplateBudgetField,
  TemplateBudgetGroup,
  TemplateBudgetSubGroup,
} from '@modules/op-plan-template/types/template-budget.type';

const materializeField = (field: TemplateBudgetField): IBudgetField => ({
  uid: randomUUID(),
  label: field.label,
  order: field.order,
  value: null,
});

const materializeSubGroup = (group: TemplateBudgetSubGroup): IBudgetGroup => ({
  uid: randomUUID(),
  label: group.label,
  order: group.order,
  fields: group.fields.map(materializeField),
});

const materializeGroup = (group: TemplateBudgetGroup): IBudgetGroup => ({
  uid: randomUUID(),
  label: group.label,
  order: group.order,
  fields: group.fields.map(materializeField),
  groups: group.groups.map(materializeSubGroup),
});

const materializeCategory = (
  category: TemplateBudgetCategory,
): IBudgetCategory => ({
  uid: randomUUID(),
  kind: category.kind,
  label: category.label,
  order: category.order,
  fields: category.fields.map(materializeField),
  groups: category.groups.map(materializeGroup),
});

/**
 * Deep-copies a template budget blueprint (`TemplateBudgetCategory[]`) into an
 * OP-plan {@link IBudgetTree}. Every node gets a fresh uid and every field an
 * empty (`null`) value — the template carries structure only, the plan carries
 * the entered amounts. Categories whose `hiddenForEntityIds` includes the
 * owning entity's id are omitted (Revenue visibility, resolved at creation).
 */
export const materializeTemplateBudget = (
  categories: TemplateBudgetCategory[],
  entityId: number,
): IBudgetTree => ({
  uid: randomUUID(),
  categories: categories
    .filter(
      (category) => !(category.hiddenForEntityIds ?? []).includes(entityId),
    )
    .map(materializeCategory),
});
