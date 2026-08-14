import { assignSectionIdentity, assignSectionUids } from './section-uids.util';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('assignSectionIdentity', () => {
  it('fills a missing uid (UUID v4) and order for each section', () => {
    const sections: Record<
      string,
      { title: string; uid?: unknown; order?: unknown }
    > = {
      section1: { title: 'Overview' },
      section4: { title: 'Operational Plan' },
    };

    const result = assignSectionIdentity(sections);

    expect(result.changed).toBe(true);
    expect(result.fieldsUpdated).toBe(4); // 2 uids + 2 orders
    expect(sections.section1.uid).toMatch(UUID_V4);
    expect(sections.section4.uid).toMatch(UUID_V4);
  });

  it('derives order from the legacy numeric key suffix', () => {
    const sections: Record<string, { title: string; order?: unknown }> = {
      section1: { title: 'a' },
      section3: { title: 'b' },
      section7: { title: 'c' },
    };

    assignSectionIdentity(sections);

    expect(sections.section1.order).toBe(1);
    expect(sections.section3.order).toBe(3);
    expect(sections.section7.order).toBe(7);
  });

  it('falls back to position for non-numeric (dynamic) keys', () => {
    const sections: Record<string, { title: string; order?: unknown }> = {
      abc123def: { title: 'a' }, // no trailing number
      another: { title: 'b' },
    };

    assignSectionIdentity(sections);

    expect(sections.abc123def.order).toBe(1);
    expect(sections.another.order).toBe(2);
  });

  it('NEVER regenerates an existing uid (cross-section refs depend on stability)', () => {
    const sections = {
      section1: { title: 'a', uid: 'keep-me-stable', order: 1 },
    };

    const result = assignSectionIdentity(sections);

    expect(sections.section1.uid).toBe('keep-me-stable');
    expect(result.changed).toBe(false);
    expect(result.fieldsUpdated).toBe(0);
  });

  it('preserves an existing order, including order === 0', () => {
    const sections = {
      section1: { title: 'a', uid: 'u1', order: 0 },
      section2: { title: 'b', uid: 'u2', order: 5 },
    };

    assignSectionIdentity(sections);

    expect(sections.section1.order).toBe(0);
    expect(sections.section2.order).toBe(5);
  });

  it('is idempotent — a second pass changes nothing', () => {
    const sections: Record<
      string,
      { title: string; uid?: unknown; order?: unknown }
    > = {
      section1: { title: 'a' },
      section6: { title: 'b' },
    };

    assignSectionIdentity(sections);
    const firstUid = sections.section1.uid;

    const second = assignSectionIdentity(sections);

    expect(second.changed).toBe(false);
    expect(second.fieldsUpdated).toBe(0);
    expect(sections.section1.uid).toBe(firstUid);
  });

  it('no-ops on non-object input and skips non-object section values', () => {
    expect(assignSectionIdentity(null)).toEqual({
      changed: false,
      fieldsUpdated: 0,
    });

    const sections = { section1: 'not-an-object' } as unknown;
    expect(assignSectionIdentity(sections)).toEqual({
      changed: false,
      fieldsUpdated: 0,
    });
  });
});

describe('assignSectionUids — budget tree', () => {
  it('stamps uids across the budget tree (tree, categories, groups, sub-groups, fields) and is idempotent', () => {
    const sections: Record<string, unknown> = {
      s1: {
        title: 'Budget',
        budgetData: {
          categories: [
            {
              kind: 'operating_expenditure',
              label: 'Operating Expenditure',
              fields: [{ label: 'Direct', order: 0, value: null }],
              groups: [
                {
                  label: 'Group',
                  order: 0,
                  fields: [{ label: 'Basic Salaries', order: 0, value: 5 }],
                  groups: [
                    {
                      label: 'Sub',
                      order: 0,
                      fields: [{ label: 'Nested', order: 0, value: 1 }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    };

    const first = assignSectionUids(sections);
    // tree + category + category-field + group + group-field + subgroup + subgroup-field = 7
    expect(first.fieldsUpdated).toBe(7);

    const budget: any = (sections.s1 as any).budgetData;
    expect(budget.uid).toMatch(UUID_V4);
    expect(budget.categories[0].uid).toMatch(UUID_V4);
    expect(budget.categories[0].fields[0].uid).toMatch(UUID_V4);
    expect(budget.categories[0].groups[0].uid).toMatch(UUID_V4);
    expect(budget.categories[0].groups[0].groups[0].fields[0].uid).toMatch(
      UUID_V4,
    );

    // Idempotent: a second pass writes nothing.
    expect(assignSectionUids(sections).fieldsUpdated).toBe(0);
  });
});

// AOP-6971: sections can hold several tables in `tables[]`; every one of them
// needs row uids, or comments cannot anchor to their rows.
describe('assignSectionUids — section tables[]', () => {
  it('stamps a uid on every table and row in tables[]', () => {
    const sections = {
      sec: {
        tables: [
          { uid: 'tbl-a', columns: [], data: [{ 'c-1': {} }] },
          { columns: [], data: [{ 'c-2': {} }, { 'c-2': {} }] },
        ],
      },
    };

    const result = assignSectionUids(sections);

    expect(result.changed).toBe(true);
    // The pre-seeded table uid is preserved; the second table gets a fresh one.
    expect(sections.sec.tables[0].uid).toBe('tbl-a');
    expect(sections.sec.tables[1].uid).toMatch(UUID_V4);
    for (const table of sections.sec.tables) {
      for (const row of table.data) {
        expect((row as { uid?: string }).uid).toMatch(UUID_V4);
      }
    }
  });

  it('stamps a row shared by `table` and `tables[0]` exactly once', () => {
    // Materialization hands both fields the same row objects, so the two views
    // must report the same uid rather than drift apart.
    const row: Record<string, unknown> = {};
    const shared = { uid: 'tbl-a', columns: [], data: [row] };
    const sections = { sec: { table: shared, tables: [shared] } };

    const result = assignSectionUids(sections);

    expect(result.fieldsUpdated).toBe(1);
    expect(row.uid).toMatch(UUID_V4);
  });
});
