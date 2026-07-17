import { buildDefaultTemplateBudget } from './default-template-budget.util';
import { EBudgetCategoryKind } from '../../../common/enums/budget-category-kind.enum';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('buildDefaultTemplateBudget', () => {
  it('produces Revenue + Operating Expenditure + Capital Expenditure in order', () => {
    const categories = buildDefaultTemplateBudget();
    expect(categories.map((c) => c.kind)).toEqual([
      EBudgetCategoryKind.REVENUE,
      EBudgetCategoryKind.EXPENDITURE,
      EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    ]);
    expect(categories.map((c) => c.order)).toEqual([0, 1, 2]);
    expect(categories.map((c) => c.label)).toEqual([
      'Revenue',
      'Operating Expenditure',
      'Capital Expenditure',
    ]);
  });

  it('shapes Revenue and Capital as flat field lists, Operating as groups', () => {
    const [rev, op, cap] = buildDefaultTemplateBudget();

    expect(rev.groups).toHaveLength(0);
    expect(rev.fields.map((f) => f.label)).toEqual([
      'Interest Income',
      'Fees Income',
      'Other Income',
    ]);

    expect(op.fields).toHaveLength(0);
    expect(op.groups.map((g) => g.label)).toEqual([
      'Communication',
      'Fees For Capital Management',
      'General Expenses',
      'Information technology costs',
      'Initiatives',
      'Insurance',
      'Maintenance and repairs',
      'Office rent',
      'Professional services fees',
      'Salaries & other pers. exps',
      'Trainings',
      'Travel and meetings',
    ]);
    expect(op.groups.map((g) => g.fields.length)).toEqual([
      7, 1, 11, 4, 1, 3, 5, 1, 10, 2, 4, 7,
    ]);

    expect(cap.groups).toHaveLength(0);
    expect(cap.fields).toHaveLength(8);
  });

  it('has no sub-groups by default (groups are leaf containers)', () => {
    const [, op] = buildDefaultTemplateBudget();
    expect(op.groups.every((g) => g.groups.length === 0)).toBe(true);
  });

  it('assigns contiguous 0-based order within each sibling list', () => {
    const [, op] = buildDefaultTemplateBudget();
    expect(op.groups.map((g) => g.order)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(op.groups[0].fields.map((f) => f.order)).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ]);
  });

  it('carries no values or hiddenForEntityIds (values-less blueprint)', () => {
    const categories = buildDefaultTemplateBudget();
    for (const c of categories) {
      expect(c.hiddenForEntityIds).toBeUndefined();
      const allFields = [...c.fields, ...c.groups.flatMap((g) => g.fields)];
      expect(allFields.every((f) => !('value' in f))).toBe(true);
    }
  });

  it('stamps unique UUID v4 uids across the whole tree', () => {
    const categories = buildDefaultTemplateBudget();
    const uids: string[] = [];
    for (const c of categories) {
      uids.push(c.uid);
      c.fields.forEach((f) => uids.push(f.uid));
      c.groups.forEach((g) => {
        uids.push(g.uid);
        g.fields.forEach((f) => uids.push(f.uid));
      });
    }
    // 3 categories + 12 groups + 67 fields = 82 uids.
    expect(uids).toHaveLength(82);
    expect(uids.every((u) => UUID_V4.test(u))).toBe(true);
    expect(new Set(uids).size).toBe(uids.length);
  });

  it('mints fresh uids on every call', () => {
    const a = buildDefaultTemplateBudget();
    const b = buildDefaultTemplateBudget();
    expect(a[0].uid).not.toBe(b[0].uid);
    expect(a[1].groups[0].fields[0].uid).not.toBe(b[1].groups[0].fields[0].uid);
  });
});
