import { BudgetData } from '@common/database/schemas/budget-data.schema';
import {
  IBudgetField,
  IBudgetGroup,
  IBudgetTree,
} from '@modules/operation-plan/interfaces/budget-tree.interface';
import { normalizeLabel } from '@modules/operation-plan/utils/copy-table-data.util';

/** Any budget node that can own fields and nested groups. */
interface IBudgetFieldsContainer {
  fields?: IBudgetField[];
  groups?: IBudgetGroup[];
}

/**
 * Flattens every field under a category/group in tree order: the node's own
 * `fields` first, then each of its `groups` depth-first. This order defines
 * "first match in tree order wins" for duplicate labels.
 */
const flattenFields = (node: IBudgetFieldsContainer): IBudgetField[] => [
  ...(node.fields ?? []),
  ...(node.groups ?? []).flatMap(flattenFields),
];

/**
 * Copies entered budget amounts from a source plan's budget tree into a
 * freshly materialized target tree, mutating the target in place
 * (AOP-6775 AC 3.2.2).
 *
 * Categories are paired by normalized label — NOT by `kind`, since many
 * categories of the same kind may exist. Within a paired category, fields are
 * matched by normalized label across the whole subtree (groups/sub-groups
 * flattened), so a field that moved between groups across template generations
 * still matches; the first label match in tree order wins.
 *
 * Only `value` moves: target uids, labels, order and grouping stay exactly as
 * materialized. Unmatched target fields keep their materialized `null`;
 * source-only fields are dropped.
 */
export const copyBudgetValues = (
  source: BudgetData,
  target: IBudgetTree,
): void => {
  for (const targetCategory of target.categories ?? []) {
    const sourceCategory = (source.categories ?? []).find(
      (category) =>
        normalizeLabel(category.label) === normalizeLabel(targetCategory.label),
    );
    if (!sourceCategory) {
      continue;
    }

    const sourceFields = flattenFields(sourceCategory);
    for (const targetField of flattenFields(targetCategory)) {
      const sourceField = sourceFields.find(
        (field) =>
          normalizeLabel(field.label) === normalizeLabel(targetField.label),
      );
      if (sourceField) {
        targetField.value = sourceField.value;
      }
    }
  }
};
