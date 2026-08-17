import { EBudgetCategoryKind } from '../../../common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '../../../common/enums/operation-plan.enum';
import { TemplateBudgetCategory } from '../../op-plan-template/types/template-budget.type';
import { materializeTemplateBudget } from './template-budget-to-op-budget.util';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const templateCategories = (): TemplateBudgetCategory[] => [
  {
    uid: 'tpl-revenue',
    kind: EBudgetCategoryKind.REVENUE,
    label: 'Revenue',
    order: 0,
    fields: [{ uid: 'tpl-rev-f1', label: 'Interest Income', order: 0 }],
    groups: [],
    hiddenForEntities: [{ id: 42, type: EOperationPlanEntityType.DEPARTMENT }],
  },
  {
    uid: 'tpl-operating',
    kind: EBudgetCategoryKind.EXPENDITURE,
    label: 'Operating Expenditure',
    order: 1,
    fields: [],
    groups: [
      {
        uid: 'tpl-op-g1',
        label: 'Salaries',
        order: 0,
        fields: [{ uid: 'tpl-op-g1-f1', label: 'Basic Salaries', order: 0 }],
        groups: [
          {
            uid: 'tpl-op-g1-sg1',
            label: 'Allowances',
            order: 0,
            fields: [{ uid: 'tpl-op-g1-sg1-f1', label: 'Housing', order: 0 }],
          },
        ],
      },
    ],
  },
  {
    uid: 'tpl-capital',
    kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    label: 'Capital Expenditure',
    order: 2,
    fields: [{ uid: 'tpl-cap-f1', label: 'IT Equipment', order: 0 }],
    groups: [],
  },
];

describe('materializeTemplateBudget', () => {
  it('copies the tree with null values and drops categories hidden for the entity', () => {
    const tree = materializeTemplateBudget(templateCategories(), {
      id: 42,
      type: EOperationPlanEntityType.DEPARTMENT,
    });

    // Revenue is hidden for department 42 → dropped.
    expect(tree.categories.map((c) => c.kind)).toEqual([
      EBudgetCategoryKind.EXPENDITURE,
      EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    ]);

    const operating = tree.categories[0];
    expect(operating.label).toBe('Operating Expenditure');
    expect(operating.order).toBe(1);

    const salaries = operating.groups[0];
    expect(salaries.label).toBe('Salaries');
    expect(salaries.fields[0]).toMatchObject({
      label: 'Basic Salaries',
      order: 0,
      value: null,
    });

    // Sub-group (level 2) preserved with null-valued fields.
    const allowances = salaries.groups?.[0];
    expect(allowances?.label).toBe('Allowances');
    expect(allowances?.fields[0]).toMatchObject({
      label: 'Housing',
      value: null,
    });
  });

  it('keeps a hidden Revenue category for an entity not in the hidden list', () => {
    const tree = materializeTemplateBudget(templateCategories(), {
      id: 7,
      type: EOperationPlanEntityType.DEPARTMENT,
    });

    expect(tree.categories.map((c) => c.kind)).toEqual([
      EBudgetCategoryKind.REVENUE,
      EBudgetCategoryKind.EXPENDITURE,
      EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    ]);
  });

  it('keeps Revenue for the division that shares the hidden department id', () => {
    const tree = materializeTemplateBudget(templateCategories(), {
      id: 42,
      type: EOperationPlanEntityType.DIVISION,
    });

    expect(tree.categories.map((c) => c.kind)).toContain(
      EBudgetCategoryKind.REVENUE,
    );
  });

  it('mints fresh uids distinct from the template uids', () => {
    const tree = materializeTemplateBudget(templateCategories(), {
      id: 7,
      type: EOperationPlanEntityType.DEPARTMENT,
    });

    expect(tree.uid).toMatch(UUID_V4);
    const revenue = tree.categories[0];
    expect(revenue.uid).toMatch(UUID_V4);
    expect(revenue.uid).not.toBe('tpl-revenue');
    expect(revenue.fields[0].uid).toMatch(UUID_V4);
    expect(revenue.fields[0].uid).not.toBe('tpl-rev-f1');
  });
});
