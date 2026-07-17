import {
  buildBudgetTree,
  buildDefaultBudgetTree,
  isLegacyBudgetData,
  migrateLegacyBudgetData,
} from './default-budget-tree.util';
import { EBudgetCategoryKind } from '../../../common/enums/budget-category-kind.enum';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('buildDefaultBudgetTree', () => {
  it('produces the three fixed categories in order, revenue/operating/capital', () => {
    const tree = buildDefaultBudgetTree();
    expect(tree.categories.map((c) => c.kind)).toEqual([
      EBudgetCategoryKind.REVENUE,
      EBudgetCategoryKind.EXPENDITURE,
      EBudgetCategoryKind.CAPITAL_EXPENDITURE,
    ]);
    expect(tree.categories.map((c) => c.order)).toEqual([0, 1, 2]);
    expect(tree.categories.map((c) => c.label)).toEqual([
      'Revenue',
      'Operating Expenditure',
      'Capital Expenditure',
    ]);
  });

  it('shapes each category as the AC default (fields vs groups)', () => {
    const [rev, op, cap] = buildDefaultBudgetTree().categories;
    expect(rev.fields).toHaveLength(3);
    expect(rev.groups).toHaveLength(0);
    expect(op.fields).toHaveLength(0);
    expect(op.groups.map((g) => g.label)).toEqual([
      'Salaries & Other Personal Expenses',
      'Professional Services Fees',
      'General',
      'Travel & Meetings',
    ]);
    expect(op.groups.map((g) => g.fields.length)).toEqual([9, 8, 6, 3]);
    expect(cap.fields).toHaveLength(4);
    expect(cap.groups).toHaveLength(0);
  });

  it('defaults every field value to null', () => {
    const values: (number | null)[] = [];
    for (const c of buildDefaultBudgetTree().categories) {
      values.push(...c.fields.map((f) => f.value));
      for (const g of c.groups) values.push(...g.fields.map((f) => f.value));
    }
    expect(values).toHaveLength(33);
    expect(values.every((v) => v === null)).toBe(true);
  });

  it('assigns contiguous 0-based order within each sibling list', () => {
    const [, op] = buildDefaultBudgetTree().categories;
    expect(op.groups.map((g) => g.order)).toEqual([0, 1, 2, 3]);
    expect(op.groups[0].fields.map((f) => f.order)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8,
    ]);
  });

  it('stamps unique UUID v4 uids on the tree, categories, groups and fields', () => {
    const tree = buildDefaultBudgetTree();
    const uids: string[] = [tree.uid as string];
    for (const c of tree.categories) {
      uids.push(c.uid);
      c.fields.forEach((f) => uids.push(f.uid));
      c.groups.forEach((g) => {
        uids.push(g.uid);
        g.fields.forEach((f) => uids.push(f.uid));
      });
    }
    expect(uids.every((u) => UUID_V4.test(u))).toBe(true);
    expect(new Set(uids).size).toBe(uids.length); // all unique
  });
});

describe('buildBudgetTree (value resolver)', () => {
  it('maps legacy values onto the tree by legacyPath', () => {
    const legacy: Record<string, number> = {
      'revenue.interest': 100,
      'expenditure.operating.salaries': 20,
      'expenditure.capital.vehicle': 10,
    };
    const tree = buildBudgetTree((path) => legacy[path] ?? null);

    const rev = tree.categories[0];
    expect(rev.fields.find((f) => f.label === 'Interest Income')?.value).toBe(
      100,
    );

    const op = tree.categories[1];
    expect(
      op.groups[0].fields.find((f) => f.label === 'Basic Salaries')?.value,
    ).toBe(20);

    const cap = tree.categories[2];
    expect(cap.fields.find((f) => f.label === 'Motor Vehicle')?.value).toBe(10);

    // Unmapped fields stay null.
    expect(rev.fields.find((f) => f.label === 'Fees Income')?.value).toBeNull();
  });
});

describe('isLegacyBudgetData', () => {
  it('detects the legacy fixed shape and rejects the new tree shape', () => {
    expect(
      isLegacyBudgetData({ revenue: { interest: 1 }, expenditure: {} }),
    ).toBe(true);
    expect(isLegacyBudgetData({ expenditure: { capital: {} } })).toBe(true);
    // Already migrated → not legacy (idempotency guard).
    expect(isLegacyBudgetData({ categories: [] })).toBe(false);
    expect(isLegacyBudgetData(null)).toBe(false);
    expect(isLegacyBudgetData({ uid: 'x' })).toBe(false);
  });
});

describe('migrateLegacyBudgetData', () => {
  const legacy = {
    uid: 'old-uid',
    revenue: { interest: 100, fees: 50, other: 0 },
    expenditure: {
      capital: { vehicle: 10, it: 5, equipment: null, software: null },
      operating: { salaries: 20, pension: null },
      serviceFee: { audit: 7 },
      general: { office: 3 },
      travel: { conferences: 2 },
    },
  };

  it('preserves every legacy value at the right field, defaulting missing to null', () => {
    const tree = migrateLegacyBudgetData(legacy);
    const [rev, op, cap] = tree.categories;

    expect(rev.fields.find((f) => f.label === 'Interest Income')?.value).toBe(
      100,
    );
    expect(rev.fields.find((f) => f.label === 'Fees Income')?.value).toBe(50);
    expect(rev.fields.find((f) => f.label === 'Other Income')?.value).toBe(0);

    const salaries = op.groups[0].fields;
    expect(salaries.find((f) => f.label === 'Basic Salaries')?.value).toBe(20);
    expect(
      salaries.find((f) => f.label === 'Employee Pension Fund Contingency')
        ?.value,
    ).toBeNull();

    expect(cap.fields.find((f) => f.label === 'Motor Vehicle')?.value).toBe(10);
    expect(
      cap.fields.find(
        (f) => f.label === 'IT Infrastructure and Telecommunication',
      )?.value,
    ).toBe(5);
    expect(cap.fields.find((f) => f.label === 'Software')?.value).toBeNull();
  });

  it('produces the same structure as the default seed (only values differ)', () => {
    const migrated = migrateLegacyBudgetData(legacy);
    const seed = buildDefaultBudgetTree();
    const shape = (t: typeof seed) =>
      t.categories.map((c) => ({
        kind: c.kind,
        fields: c.fields.map((f) => f.label),
        groups: c.groups.map((g) => ({
          label: g.label,
          fields: g.fields.map((f) => f.label),
        })),
      }));
    expect(shape(migrated)).toEqual(shape(seed));
  });

  it('total of expenditure (operating + capital) matches the legacy leaves', () => {
    const tree = migrateLegacyBudgetData(legacy);
    const sumExpenditure = tree.categories
      .filter((c) => c.kind !== EBudgetCategoryKind.REVENUE)
      .flatMap((c) => [...c.fields, ...c.groups.flatMap((g) => g.fields)])
      .reduce((acc, f) => acc + (f.value ?? 0), 0);
    // 10 + 5 (capital) + 20 (operating) + 7 (serviceFee) + 3 (general) + 2 (travel)
    expect(sumExpenditure).toBe(47);
  });
});

describe('migrateLegacyBudgetData — uid preservation', () => {
  const legacy = {
    uid: 'root-uid',
    revenue: { uid: 'rev-uid', interest: 100 },
    expenditure: {
      uid: 'exp-uid',
      capital: { uid: 'cap-uid', vehicle: 10 },
      operating: { uid: 'op-uid', salaries: 20 },
      serviceFee: { uid: 'svc-uid', audit: 7 },
      general: { uid: 'gen-uid', office: 3 },
      travel: { uid: 'trv-uid', conferences: 2 },
    },
  };

  it('carries legacy block/category uids onto the matching tree nodes', () => {
    const tree = migrateLegacyBudgetData(legacy);
    const [rev, op, cap] = tree.categories;

    expect(tree.uid).toBe('root-uid');
    expect(rev.uid).toBe('rev-uid');
    // expenditure block → Operating Expenditure category (best-effort)
    expect(op.uid).toBe('exp-uid');
    expect(cap.uid).toBe('cap-uid');
    // operating/serviceFee/general/travel → their Operating groups
    const byLabel = (label: string) =>
      op.groups.find((g) => g.label === label)?.uid;
    expect(byLabel('Salaries & Other Personal Expenses')).toBe('op-uid');
    expect(byLabel('Professional Services Fees')).toBe('svc-uid');
    expect(byLabel('General')).toBe('gen-uid');
    expect(byLabel('Travel & Meetings')).toBe('trv-uid');
  });

  it('mints fresh uids for leaf fields (legacy leaves had none)', () => {
    const tree = migrateLegacyBudgetData(legacy);
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const rev = tree.categories[0];
    expect(rev.fields.every((f) => uuid.test(f.uid))).toBe(true);
  });

  it('falls back to fresh uids when a legacy block has no uid', () => {
    const tree = migrateLegacyBudgetData({
      revenue: { interest: 1 },
      expenditure: { capital: { vehicle: 2 } },
    });
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(uuid.test(tree.categories[0].uid)).toBe(true);
  });

  it('seed still gets all fresh uids (no legacy source)', () => {
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const seed = buildDefaultBudgetTree();
    expect(uuid.test(seed.categories[1].uid)).toBe(true);
  });
});
