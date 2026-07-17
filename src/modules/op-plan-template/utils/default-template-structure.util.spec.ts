import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { BudgetItem } from '@modules/op-plan-template/types/template-item.type';
import { buildDefaultTemplateBudget } from '@modules/op-plan-template/utils/default-template-budget.util';
import { buildDefaultTemplateStructure } from '@modules/op-plan-template/utils/default-template-structure.util';

describe('buildDefaultTemplateStructure', () => {
  it('builds 7 sections in legacy order with the expected item types', () => {
    const { sections } = buildDefaultTemplateStructure();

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

  it('seeds the Budget item from buildDefaultTemplateBudget', () => {
    const { sections } = buildDefaultTemplateStructure();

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
      stripUids(buildDefaultTemplateBudget()),
    );
  });

  it('marks only Work Programmes visible for subsidiary', () => {
    const { sections } = buildDefaultTemplateStructure();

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
      const { sections } = buildDefaultTemplateStructure();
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
});
