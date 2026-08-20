import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';
import {
  BudgetItem,
  ManpowerTableItem,
  WorkProgrammesItem,
} from '@modules/op-plan-template/types/template-item.type';
import { buildLegacyTemplateBudget } from '@modules/op-plan-template/utils/legacy-template-budget.util';
import { buildDefaultTemplateStructure } from '@modules/op-plan-template/utils/default-template-structure.util';

/** The 12 seeded organizational work programmes, in `work_program` id order. */
const WORK_PROGRAMME_NAMES = [
  'Pillar 1: Promote Intra-Africa trade and AfCFTA implementation',
  'Pillar 2: Facilitate Industrialization and Export Development in Africa',
  'Pillar 3: Strengthen Leadership in Global Trade Banking in Africa',
  'Pillar 4: Improve Financial Sustainability',
  'Objective 5: Improve Stakeholder Satisfaction',
  'Objective 6: Improve Business Development',
  'Objective 7: Improve Stakeholder Engagement',
  'Objective 8: Improve Operating Efficiency',
  'Objective 9: Strengthen Enterprise Risk Management',
  'Objective 10: Improve Organisational Structure and Capacity',
  'DIGITAL BUSINESS',
  'AFREXIMBANK SUBSIDIARIES',
];

const workProgrammesItem = (
  sections: ReturnType<typeof buildDefaultTemplateStructure>['sections'],
): WorkProgrammesItem =>
  sections
    .flatMap((section) => section.items)
    .find(
      (item): item is WorkProgrammesItem =>
        item.type === ETemplateItemType.WORK_PROGRAMMES,
    )!;

const manpowerItem = (
  sections: ReturnType<typeof buildDefaultTemplateStructure>['sections'],
): ManpowerTableItem =>
  sections
    .flatMap((section) => section.items)
    .find(
      (item): item is ManpowerTableItem =>
        item.type === ETemplateItemType.MANPOWER_TABLE,
    )!;

describe('buildDefaultTemplateStructure', () => {
  it('builds 7 sections in legacy order with the expected item types', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);

    expect(sections).toHaveLength(7);
    expect(sections.map((section) => section.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(
      sections.map((section) => section.items.map((item) => item.type)),
    ).toEqual([
      // §1 Overview — three subsection/description pairs
      [
        ETemplateItemType.SUBSECTION,
        ETemplateItemType.TEXT_AREA,
        ETemplateItemType.SUBSECTION,
        ETemplateItemType.TEXT_AREA,
        ETemplateItemType.SUBSECTION,
        ETemplateItemType.TEXT_AREA,
      ],
      // §2 Work Programmes
      [ETemplateItemType.WORK_PROGRAMMES],
      // §3 Collaboration — Key Processes table
      [ETemplateItemType.KEY_PROCESSES],
      // §4 Operational Plan — OP Plan Elements
      [ETemplateItemType.OP_PLAN_ELEMENTS],
      // §5 Manpower — subsection/description pair + Manpower table
      [
        ETemplateItemType.SUBSECTION,
        ETemplateItemType.TEXT_AREA,
        ETemplateItemType.MANPOWER_TABLE,
      ],
      // §6 Budget
      [ETemplateItemType.BUDGET],
      // §7 Risks and Mitigants
      [ETemplateItemType.RISKS_MITIGANTS_TABLE],
    ]);
  });

  // AOP-7080: the legacy hardcoded Manpower table renders the unit's parent
  // Division/Department second; the blueprint has to reproduce it or a migrated
  // template comes out one column short of the structure it replaced.
  it('seeds the 7 predefined Manpower columns in legacy order', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);

    expect(manpowerItem(sections).columns.map(({ label }) => label)).toEqual([
      '{Organization Entity Short Name}',
      'Division/Department',
      'Current Staff {OP Year-1}',
      'Total {OP Year-1}',
      'Required Additional {OP Year}',
      'Total Required Additional {OP Year}',
      'Total {OP Year}',
    ]);
  });

  it('marks every predefined Manpower column mandatory, with unique uids', () => {
    const { columns } = manpowerItem(
      buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES).sections,
    );

    expect(columns.every(({ mandatory }) => mandatory)).toBe(true);
    expect(new Set(columns.map(({ uid }) => uid)).size).toBe(columns.length);
  });

  // AOP-7081: the migrated years keep the legacy budget fields (AOP-1511's
  // Migration section) — the twelve-group default belongs to a Budget element an
  // admin adds, not to a template that has to match the plans it replaced.
  it('seeds the Budget item from buildLegacyTemplateBudget', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);

    const budgetItem = sections
      .flatMap((section) => section.items)
      .find(
        (item): item is BudgetItem => item.type === ETemplateItemType.BUDGET,
      );

    expect(budgetItem).toBeDefined();

    // uids are freshly generated per call, so strip them and compare the full
    // category tree (kind/label/order + nested groups/fields).
    const stripUids = (value: unknown): unknown => {
      if (Array.isArray(value)) {
        return value.map(stripUids);
      }
      if (value && typeof value === 'object') {
        return Object.fromEntries(
          Object.entries(value as Record<string, unknown>)
            .filter(([key]) => key !== 'uid')
            .map(([key, val]) => [key, stripUids(val)]),
        );
      }
      return value;
    };

    expect(stripUids(budgetItem!.categories)).toEqual(
      stripUids(buildLegacyTemplateBudget()),
    );
  });

  it('marks only Work Programmes visible for subsidiary', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);

    for (const section of sections) {
      const isWorkProgrammes = section.items.some(
        (item) => item.type === ETemplateItemType.WORK_PROGRAMMES,
      );

      expect(section.visibleForSubsidiary).toBe(isWorkProgrammes);
      for (const item of section.items) {
        expect(item.visibleForSubsidiary).toBe(isWorkProgrammes);
      }
    }
  });

  it('stamps fresh unique uids on sections and items', () => {
    const collectUids = () => {
      const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);
      return [
        ...sections.map((section) => section.uid),
        ...sections.flatMap((section) => section.items.map((item) => item.uid)),
      ];
    };

    const first = collectUids();
    const second = collectUids();

    // No collisions within a single build.
    expect(new Set(first).size).toBe(first.length);
    // Two builds share no identities (independent template documents).
    const overlap = first.filter((uid) => second.includes(uid));
    expect(overlap).toEqual([]);
  });

  it('seeds one Work Programmes pillar per organizational work programme, in order', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);
    const pillars = workProgrammesItem(sections).pillars!;

    expect(pillars.map((pillar) => pillar.name)).toEqual(WORK_PROGRAMME_NAMES);
    expect(pillars.map((pillar) => pillar.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    // Assignment defaults to none (AOP-6181 AC 5.3).
    expect(
      pillars.every((pillar) => pillar.assignedEntities.length === 0),
    ).toBe(true);
  });

  it('gives every pillar the legacy Strategic + New Products tables', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);
    const [pillar1] = workProgrammesItem(sections).pillars!;

    expect(pillar1.tables.map((table) => table.order)).toEqual([1, 2]);
    expect(pillar1.tables[0].label).toEqual([
      {
        kind: 'text',
        value: 'Strategic Initiatives and Activities: to be provided by ',
      },
      {
        kind: 'token',
        token: ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES,
      },
    ]);
    expect(pillar1.tables[0].columns.map((column) => column.label)).toEqual([
      'Strategic Initiative OR Activity to be implemented',
      'Detailed description and background to the initiative',
      'Specific activities involved',
      'Measurable targets',
      'Timeline for achievement within the year',
    ]);
    // The legacy column tooltips — the first column never had one.
    expect(pillar1.tables[0].columns.map((column) => !!column.tooltip)).toEqual(
      [false, true, true, true, true],
    );
    expect(pillar1.tables[1].label).toEqual([
      { kind: 'text', value: 'New Products Proposed (if any):' },
    ]);
    expect(pillar1.tables[1].columns.map((column) => column.label)).toEqual([
      'Proposed Product',
      'Brief Description',
      'Implementation Timeline',
    ]);
    // No pillar table is required — the legacy tables had no "≥1 row" rule.
    expect(pillar1.tables.every((table) => table.required === false)).toBe(
      true,
    );
  });

  it('gives Pillar 4 the extended strategic title and a funding-strategies table', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);
    const pillar4 = workProgrammesItem(sections).pillars![3];

    expect(pillar4.tables.map((table) => table.order)).toEqual([1, 2, 3]);
    expect(pillar4.tables[0].label?.[0]).toEqual({
      kind: 'text',
      value:
        'Strategic Initiatives, Activities, Funding strategies, Equity ' +
        'mobilisation plan: to be provided by ',
    });
    expect(pillar4.tables[1].label).toEqual([
      { kind: 'text', value: 'Funding Strategies for the year (TRMA)' },
    ]);
    expect(pillar4.tables[1].columns[0].label).toBe(
      'Funding Strategies for the year (TRMA)',
    );
    expect(pillar4.tables[2].label).toEqual([
      { kind: 'text', value: 'New Products Proposed (if any):' },
    ]);
  });

  it('stamps unique uids across every pillar, table and column', () => {
    const { sections } = buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES);
    const pillars = workProgrammesItem(sections).pillars!;

    // The service rejects a duplicate uid anywhere in the element
    // (WORK_PROGRAMMES_DUPLICATE_UID), so the seed must not collide.
    const uids = pillars.flatMap((pillar) => [
      pillar.uid,
      ...pillar.tables.flatMap((table) => [
        table.uid,
        ...table.columns.map((column) => column.uid),
      ]),
    ]);

    expect(uids.every((uid) => typeof uid === 'string' && uid.length > 0)).toBe(
      true,
    );
    expect(new Set(uids).size).toBe(uids.length);
  });

  it('leaves the element without pillars when no work programmes exist', () => {
    const { sections } = buildDefaultTemplateStructure([]);

    expect(workProgrammesItem(sections).pillars).toEqual([]);
  });
});
