import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { DEFAULT_BUDGET_SPEC } from '@modules/operation-plan/utils/default-budget-tree.util';
import { buildLegacyTemplateBudget } from '@modules/op-plan-template/utils/legacy-template-budget.util';
import {
  TemplateBudgetCategory,
  TemplateBudgetField,
} from '@modules/op-plan-template/types/template-budget.type';

/**
 * Unit tests for the migration-seeded templates' budget blueprint (AOP-7081).
 * The shape is pinned literally, not derived from `DEFAULT_BUDGET_SPEC`, so a
 * change to either side shows up as a failing test rather than as two specs
 * agreeing with each other about the wrong thing.
 */
describe('buildLegacyTemplateBudget', () => {
  const labels = (fields: TemplateBudgetField[]) =>
    fields.map(({ label }) => label);

  const categoryByKind = (
    categories: TemplateBudgetCategory[],
    kind: EBudgetCategoryKind,
  ) => categories.find((category) => category.kind === kind)!;

  it('builds the three legacy categories in order', () => {
    const categories = buildLegacyTemplateBudget();

    expect(
      categories.map(({ kind, label, order }) => ({ kind, label, order })),
    ).toEqual([
      {
        kind: EBudgetCategoryKind.REVENUE,
        label: 'Revenue',
        order: 0,
      },
      {
        kind: EBudgetCategoryKind.EXPENDITURE,
        label: 'Operating Expenditure',
        order: 1,
      },
      {
        kind: EBudgetCategoryKind.CAPITAL_EXPENDITURE,
        label: 'Capital Expenditure',
        order: 2,
      },
    ]);
  });

  it('seeds Revenue with the three legacy income fields and no groups', () => {
    const revenue = categoryByKind(
      buildLegacyTemplateBudget(),
      EBudgetCategoryKind.REVENUE,
    );

    expect(labels(revenue.fields)).toEqual([
      'Interest Income',
      'Fees Income',
      'Other Income',
    ]);
    expect(revenue.groups).toEqual([]);
  });

  it('seeds Operating Expenditure with the four legacy groups', () => {
    const operating = categoryByKind(
      buildLegacyTemplateBudget(),
      EBudgetCategoryKind.EXPENDITURE,
    );

    expect(operating.fields).toEqual([]);
    expect(
      operating.groups.map(({ label, order, fields }) => ({
        label,
        order,
        fields: fields.length,
      })),
    ).toEqual([
      { label: 'Salaries & Other Personal Expenses', order: 0, fields: 9 },
      { label: 'Professional Services Fees', order: 1, fields: 8 },
      { label: 'General', order: 2, fields: 6 },
      { label: 'Travel & Meetings', order: 3, fields: 3 },
    ]);
  });

  // The one the bug report names: the twelve-group default put eight
  // newest-format fields here instead of the legacy four.
  it('seeds Capital Expenditure with the four legacy fields and no groups', () => {
    const capital = categoryByKind(
      buildLegacyTemplateBudget(),
      EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    );

    expect(labels(capital.fields)).toEqual([
      'Motor Vehicle',
      'IT Infrastructure and Telecommunication',
      'Furniture, Office Equipment & Computers',
      'Software',
    ]);
    expect(capital.groups).toEqual([]);
  });

  it('carries no sub-groups — the legacy structure is two levels deep', () => {
    const groups = buildLegacyTemplateBudget().flatMap(
      (category) => category.groups,
    );

    expect(groups.length).toBeGreaterThan(0);
    expect(
      groups.every(({ groups: subGroups }) => subGroups.length === 0),
    ).toBe(true);
  });

  it('numbers fields contiguously from zero within every parent', () => {
    for (const category of buildLegacyTemplateBudget()) {
      expect(category.fields.map(({ order }) => order)).toEqual(
        category.fields.map((_, index) => index),
      );

      for (const group of category.groups) {
        expect(group.fields.map(({ order }) => order)).toEqual(
          group.fields.map((_, index) => index),
        );
      }
    }
  });

  it('stamps fresh unique uids, so two templates share no identities', () => {
    const collect = () =>
      buildLegacyTemplateBudget().flatMap((category) => [
        category.uid,
        ...category.fields.map(({ uid }) => uid),
        ...category.groups.flatMap((group) => [
          group.uid,
          ...group.fields.map(({ uid }) => uid),
        ]),
      ]);

    const first = collect();
    const second = collect();

    expect(new Set(first).size).toBe(first.length);
    expect(first.filter((uid) => second.includes(uid))).toEqual([]);
  });

  it('carries no migration-only fields onto the template', () => {
    const [revenue] = buildLegacyTemplateBudget();

    // `legacyPath` / `legacyUidPath` address a legacy OP document; a template
    // has none to read values or inherit uids from.
    expect(revenue).not.toHaveProperty('legacyUidPath');
    expect(revenue.fields[0]).not.toHaveProperty('legacyPath');
    expect(revenue.fields[0]).not.toHaveProperty('value');
  });

  it('covers every category the OP-plan spec defines', () => {
    // Guards the mapping itself: a category added to DEFAULT_BUDGET_SPEC must
    // reach the template, not be silently dropped.
    expect(buildLegacyTemplateBudget()).toHaveLength(
      DEFAULT_BUDGET_SPEC.length,
    );
  });
});
