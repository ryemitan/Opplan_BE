import { randomUUID } from 'node:crypto';

import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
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
 * the entered amounts. Categories whose `hiddenForEntities` lists the owning
 * entity are omitted (Revenue visibility, resolved at creation). The entity is
 * matched on type *and* id: departments and divisions number independently, so
 * an id alone would hide Revenue for the same-numbered row of the other type.
 */
export const materializeTemplateBudget = (
  categories: TemplateBudgetCategory[],
  entity: { id: number; type: EOperationPlanEntityType },
): IBudgetTree => ({
  uid: randomUUID(),
  categories: categories
    .filter(
      (category) =>
        !(category.hiddenForEntities ?? []).some(
          (hidden) => hidden.id === entity.id && hidden.type === entity.type,
        ),
    )
    .map(materializeCategory),
});
