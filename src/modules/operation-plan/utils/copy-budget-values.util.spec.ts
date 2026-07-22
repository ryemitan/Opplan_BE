import { BudgetData } from '@common/database/schemas/budget-data.schema';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import {
  IBudgetField,
  IBudgetTree,
} from '@modules/operation-plan/interfaces/budget-tree.interface';
import { copyBudgetValues } from '@modules/operation-plan/utils/copy-budget-values.util';

const field = (
  uid: string,
  label: string,
  value: number | null,
  order = 0,
): IBudgetField => ({ uid, label, order, value });

/** Source plan tree: values entered, fields nested differently from the target. */
const makeSource = (): BudgetData =>
  ({
    uid: 'source-budget-uid',
    categories: [
      {
        uid: 'src-revenue',
        kind: EBudgetCategoryKind.REVENUE,
        label: '  REVENUE ',
        order: 0,
        fields: [field('src-f1', 'Interest Income', 100)],
        groups: [],
      },
      {
        uid: 'src-operating',
        kind: EBudgetCategoryKind.EXPENDITURE,
        label: 'Operating Expenditure',
        order: 1,
        fields: [field('src-f2', 'Duplicate Label', 11)],
        groups: [
          {
            uid: 'src-g1',
            label: 'Salaries',
            order: 0,
            fields: [field('src-f3', 'Duplicate Label', 22)],
            groups: [
              {
                uid: 'src-sg1',
                label: 'Allowances',
                order: 0,
                fields: [field('src-f4', 'Housing', 33)],
              },
            ],
          },
        ],
      },
      {
        uid: 'src-capital',
        kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
        label: 'Capital Expenditure',
        order: 2,
        fields: [field('src-f5', 'Interest Income', 999)],
        groups: [],
      },
    ],
  }) as BudgetData;

/** Freshly materialized target tree: fresh uids, every value null. */
const makeTarget = (): IBudgetTree => ({
  uid: 'target-budget-uid',
  categories: [
    {
      uid: 'tgt-revenue',
      kind: EBudgetCategoryKind.REVENUE,
      label: 'Revenue',
      order: 0,
      fields: [
        field('tgt-f1', ' interest income ', null),
        field('tgt-f2', 'Fees Income', null),
      ],
      groups: [],
    },
    {
      uid: 'tgt-operating',
      kind: EBudgetCategoryKind.EXPENDITURE,
      label: 'Operating Expenditure',
      order: 1,
      fields: [
        field('tgt-f3', 'Duplicate Label', null),
        // Moved out of its source sub-group — must still match by label.
        field('tgt-f4', 'Housing', null),
      ],
      groups: [],
    },
    {
      uid: 'tgt-capital',
      kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
      label: 'Capital Expenditure',
      order: 2,
      // Same label as Revenue's field — must come from THIS category's pair.
      fields: [field('tgt-f5', ' interest income ', null)],
      groups: [],
    },
  ],
});

describe('copyBudgetValues', () => {
  it('copies values for fields matched by label within a label-matched category', () => {
    const target = makeTarget();
    copyBudgetValues(makeSource(), target);

    // Matched via case-insensitive + trimmed labels on category and field.
    expect(target.categories[0].fields[0].value).toBe(100);
    // Category scoping: 'Interest Income' exists in BOTH source Revenue (100,
    // first in tree order) and source Capital (999). A global matcher would
    // give Capital's field 100; category pairing must give it 999.
    expect(target.categories[2].fields[0].value).toBe(999);
  });

  it('matches fields across the category subtree with first-match-wins', () => {
    const target = makeTarget();
    copyBudgetValues(makeSource(), target);

    // 'Housing' lives in a source sub-group but directly on the target category.
    expect(target.categories[1].fields[1].value).toBe(33);
    // 'Duplicate Label' exists twice in the source category; the category-level
    // field (11) precedes the group field (22) in tree order.
    expect(target.categories[1].fields[0].value).toBe(11);
  });

  it('leaves unmatched target fields empty and never mutates target structure', () => {
    const source = makeSource();
    const target = makeTarget();
    const structureSnapshot = JSON.parse(
      JSON.stringify(target, (key, value: unknown) =>
        key === 'value' ? undefined : value,
      ),
    ) as object;

    copyBudgetValues(source, target);

    // Target-only field stays null; source-only fields ('src-f4' sub-group
    // shape, Capital category) leave no trace.
    expect(target.categories[0].fields[1].value).toBeNull();
    expect(target.categories).toHaveLength(3);

    // Everything except `value` is byte-identical to the materialized tree.
    const afterStructure = JSON.parse(
      JSON.stringify(target, (key, value: unknown) =>
        key === 'value' ? undefined : value,
      ),
    ) as object;
    expect(afterStructure).toEqual(structureSnapshot);

    // The source tree is never mutated.
    expect(source.categories[1].fields[0].value).toBe(11);
  });
});
