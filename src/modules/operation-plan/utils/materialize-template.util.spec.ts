import { EBudgetCategoryKind } from '../../../common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '../../../common/enums/operation-plan.enum';
import { ESectionContentType } from '../../../common/enums/operation-plan.enum';
import { ETemplateItemType } from '../../op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '../../op-plan-template/enums/template-title-token.enum';
import {
  MaterializationTemplate,
  materializeTemplate,
} from './materialize-template.util';
import { WorkProgrammeInput } from './work-programmes-section.util';
import { buildDefaultTemplateStructure } from '../../op-plan-template/utils/default-template-structure.util';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ENTITY = { id: 7, fullName: 'Treasury and Markets', shortName: 'TRME' };
const YEAR = 2027;
const workProgrammes = (): WorkProgrammeInput[] =>
  Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `WP ${i + 1}` }));

const template = (): MaterializationTemplate => ({
  opPlanTitleFormat: [
    { kind: 'token', token: ETemplateTitleToken.ORG_FULL_NAME },
    { kind: 'text', value: ' ' },
    { kind: 'token', token: ETemplateTitleToken.ENTITY_TYPE },
    { kind: 'text', value: ' ' },
    { kind: 'token', token: ETemplateTitleToken.CURRENT_YEAR },
    { kind: 'text', value: ' Operational Plan' },
  ],
  sections: [
    {
      uid: 'sec-narrative',
      order: 1,
      visibleForSubsidiary: false,
      titleFormat: [{ kind: 'text', value: 'Overview' }],
      items: [
        {
          uid: 'it-sub',
          type: ETemplateItemType.SUBSECTION,
          order: 1,
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [
            { kind: 'token', token: ETemplateTitleToken.ORG_SHORT_NAME },
            { kind: 'text', value: ' Mission' },
          ],
        },
        {
          uid: 'it-text',
          type: ETemplateItemType.TEXT_AREA,
          order: 2,
          label: 'Body',
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Predefined body' }],
        },
      ],
    },
    {
      uid: 'sec-wp',
      order: 2,
      visibleForSubsidiary: true,
      titleFormat: [{ kind: 'text', value: 'Work Programmes' }],
      items: [
        {
          uid: 'it-wp',
          type: ETemplateItemType.WORK_PROGRAMMES,
          order: 1,
          required: true,
          visibleForSubsidiary: true,
        },
      ],
    },
    {
      uid: 'sec-mandatory',
      order: 3,
      visibleForSubsidiary: false,
      titleFormat: [{ kind: 'text', value: 'Plan' }],
      items: [
        {
          uid: 'it-ope',
          type: ETemplateItemType.OP_PLAN_ELEMENTS,
          order: 1,
          required: true,
          visibleForSubsidiary: false,
        },
        {
          uid: 'it-budget',
          type: ETemplateItemType.BUDGET,
          order: 2,
          required: true,
          visibleForSubsidiary: false,
          categories: [
            {
              uid: 'cat-op',
              kind: EBudgetCategoryKind.EXPENDITURE,
              label: 'Operating Expenditure',
              order: 0,
              fields: [{ uid: 'f1', label: 'Salaries', order: 0 }],
              groups: [],
            },
          ],
        },
        {
          uid: 'it-kp',
          type: ETemplateItemType.KEY_PROCESSES,
          order: 3,
          required: true,
          visibleForSubsidiary: false,
          columns: [{ uid: 'kp-c1', label: 'Key Processes', mandatory: true }],
        },
        {
          uid: 'it-manpower',
          type: ETemplateItemType.MANPOWER_TABLE,
          order: 4,
          required: true,
          visibleForSubsidiary: false,
          columns: [{ uid: 'mp-c1', label: 'Unit', mandatory: true }],
        },
      ],
    },
    {
      uid: 'sec-risks',
      order: 4,
      visibleForSubsidiary: false,
      titleFormat: [{ kind: 'text', value: 'Risks' }],
      items: [
        {
          uid: 'it-risks',
          type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
          order: 1,
          required: false,
          visibleForSubsidiary: false,
          columns: [
            { uid: 'r-c1', label: 'Risks', mandatory: true },
            { uid: 'r-c2', label: 'Mitigants', mandatory: true },
          ],
        },
      ],
    },
  ],
});

describe('materializeTemplate', () => {
  it('resolves the plan title from the template title format', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    expect(plan.title).toBe(
      'Treasury and Markets Department 2027 Operational Plan',
    );
  });

  it('maps each mandatory item type to its OP section field', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    const mandatory = plan.sections['sec-mandatory'];
    expect(mandatory.entities).toEqual([]);
    expect(mandatory.manpower).toEqual([]);
    expect(mandatory.budgetData?.categories[0].kind).toBe(
      EBudgetCategoryKind.EXPENDITURE,
    );
    expect(mandatory.keyProcessesTable?.columns[0]).toMatchObject({
      header: 'Key Processes',
      accessorKey: 'kp-c1',
    });

    expect(plan.sections['sec-wp'].workPrograms).toHaveLength(12);
  });

  it('maps narrative items to content and a table item to the table field', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    const narrative = plan.sections['sec-narrative'];
    expect(narrative.content?.map((c) => c.type)).toEqual([
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
    ]);
    // The subsection predefinedText resolved (ORG_SHORT_NAME token) into the heading.
    expect(JSON.stringify(narrative.content?.[0].value)).toContain(
      'TRME Mission',
    );
    // The text-area predefinedText is rendered into the description body.
    expect(JSON.stringify(narrative.content?.[1].value)).toContain(
      'Predefined body',
    );

    const risks = plan.sections['sec-risks'];
    expect(risks.table?.columns.map((c) => c.accessorKey)).toEqual([
      'r-c1',
      'r-c2',
    ]);
    expect(risks.table?.data).toHaveLength(1);
  });

  it('filters to visibleForSubsidiary sections and items for a Subsidiary', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.SUBSIDIARY,
      'Subsidiary',
      workProgrammes(),
    );

    // Only the Work Programmes section is subsidiary-visible.
    expect(Object.keys(plan.sections)).toEqual(['sec-wp']);
    expect(plan.sections['sec-wp'].workPrograms).toHaveLength(12);
  });

  it('stamps order, templateSectionUid and section uids', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    const mandatory = plan.sections[
      'sec-mandatory'
    ] as (typeof plan.sections)[string] & {
      uid?: string;
    };
    expect(mandatory.order).toBe(3);
    expect(mandatory.templateSectionUid).toBe('sec-mandatory');
    // assignSectionIdentity stamps a fresh section uid.
    expect(mandatory.uid).toMatch(UUID_V4);
  });

  // A template whose single section holds the given items, for Add Field cases.
  const templateWithItems = (items: unknown[]): MaterializationTemplate => ({
    opPlanTitleFormat: [{ kind: 'text', value: 'Plan' }],
    sections: [
      {
        uid: 'sec-af',
        order: 1,
        visibleForSubsidiary: false,
        titleFormat: [{ kind: 'text', value: 'Overview' }],
        items: items as MaterializationTemplate['sections'][number]['items'],
      },
    ],
  });

  it('materializes an + Add Field item into an addField content marker', () => {
    const plan = materializeTemplate(
      templateWithItems([
        {
          uid: 'it-af',
          type: ETemplateItemType.ADD_FIELD,
          order: 1,
          visibleForSubsidiary: false,
        },
      ]),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    const content = plan.sections['sec-af'].content;
    expect(content?.map((c) => c.type)).toEqual([
      ESectionContentType.ADD_FIELD,
    ]);
    // Positional marker — a stable non-empty value (Content.value is required
    // and an empty {} does not survive the copy-save round-trip).
    expect(content?.[0].value).toEqual({ addField: true });
  });

  it('places the + Add Field marker at its template-defined position', () => {
    const plan = materializeTemplate(
      templateWithItems([
        {
          uid: 'it-sub',
          type: ETemplateItemType.SUBSECTION,
          order: 1,
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Mission' }],
        },
        {
          uid: 'it-af',
          type: ETemplateItemType.ADD_FIELD,
          order: 2,
          visibleForSubsidiary: false,
        },
        {
          uid: 'it-text',
          type: ETemplateItemType.TEXT_AREA,
          order: 3,
          label: 'Body',
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Body' }],
        },
      ]),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    // The marker keeps its template order (2) between the subsection and the
    // description in the ordered content[].
    expect(plan.sections['sec-af'].content?.map((c) => c.type)).toEqual([
      ESectionContentType.SUBSECTION,
      ESectionContentType.ADD_FIELD,
      ESectionContentType.DESCRIPTION,
    ]);
  });

  it('stamps required onto subsection/text-area content', () => {
    const plan = materializeTemplate(
      templateWithItems([
        {
          uid: 'it-sub',
          type: ETemplateItemType.SUBSECTION,
          order: 1,
          required: true,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Heading' }],
        },
        {
          uid: 'it-text',
          type: ETemplateItemType.TEXT_AREA,
          order: 2,
          label: 'Body',
          required: false,
          visibleForSubsidiary: false,
          predefinedText: [{ kind: 'text', value: 'Body' }],
        },
      ]),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    const content = plan.sections['sec-af'].content;
    expect(content?.[0].required).toBe(true);
    expect(content?.[1].required).toBe(false);
  });

  it('records required named elements in section.requiredParts', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    // sec-mandatory: OP Plan Elements + Budget + Key Processes + Manpower, all required.
    expect(plan.sections['sec-mandatory'].requiredParts).toEqual([
      ETemplateItemType.OP_PLAN_ELEMENTS,
      ETemplateItemType.BUDGET,
      ETemplateItemType.KEY_PROCESSES,
      ETemplateItemType.MANPOWER_TABLE,
    ]);
    // sec-wp: a single required Work Programmes element.
    expect(plan.sections['sec-wp'].requiredParts).toEqual([
      ETemplateItemType.WORK_PROGRAMMES,
    ]);
  });

  it('omits non-required elements from requiredParts', () => {
    const plan = materializeTemplate(
      template(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    // Risks table is required:false → the section carries no requiredParts.
    expect(plan.sections['sec-risks'].requiredParts).toBeUndefined();
    // A content-only narrative section has no named required elements.
    expect(plan.sections['sec-narrative'].requiredParts).toBeUndefined();
  });
});

describe('materializeTemplate with the default template structure', () => {
  const sectionByOrder = (
    plan: ReturnType<typeof materializeTemplate>,
    order: number,
  ) => Object.values(plan.sections).find((section) => section.order === order);

  it('default structure reproduces the legacy Department OP structure', () => {
    const plan = materializeTemplate(
      buildDefaultTemplateStructure(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    expect(plan.title).toBe(
      'Treasury and Markets Department (TRME) 2027 Operational Plan',
    );

    // Seven sections, in legacy order, with the legacy titles.
    expect(Object.values(plan.sections)).toHaveLength(7);
    expect(
      [1, 2, 3, 4, 5, 6, 7].map((o) => sectionByOrder(plan, o)?.title),
    ).toEqual([
      'Overview of the TRME Department',
      'Work Programmes',
      'TRME Collaboration and Synergies across the Bank',
      "TRME's Operational Plan for 2027",
      "Manpower Resources needed to support TRME's 2027 Operational Plan",
      'Budget',
      'Risks and Mitigants',
    ]);

    // §1 Overview — three subsection/description pairs, first heading resolved.
    const overview = sectionByOrder(plan, 1);
    expect(overview?.content?.map((c) => c.type)).toEqual([
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
    ]);
    expect(JSON.stringify(overview?.content?.[0].value)).toContain(
      'TRME Mission',
    );

    // §2 Work Programmes.
    expect(sectionByOrder(plan, 2)?.workPrograms).toHaveLength(12);

    // §3 Collaboration — Key Processes table columns.
    expect(
      sectionByOrder(plan, 3)?.keyProcessesTable?.columns.map((c) => c.header),
    ).toEqual([
      'Key Processes',
      'Outcomes',
      'Deliverables',
      'Primary Customers',
    ]);

    // §4 Operational Plan — OP Plan Elements placeholder.
    expect(sectionByOrder(plan, 4)?.entities).toEqual([]);

    // §5 Manpower — subsection/description pair + empty manpower placeholder.
    const manpower = sectionByOrder(plan, 5);
    expect(manpower?.manpower).toEqual([]);
    expect(manpower?.content?.map((c) => c.type)).toEqual([
      ESectionContentType.SUBSECTION,
      ESectionContentType.DESCRIPTION,
    ]);
    expect(JSON.stringify(manpower?.content?.[0].value)).toContain(
      'Required Manpower',
    );

    // §6 Budget — seeded from the template budget spec.
    expect(
      sectionByOrder(plan, 6)?.budgetData?.categories.length,
    ).toBeGreaterThan(0);

    // §7 Risks and Mitigants — table columns.
    expect(
      sectionByOrder(plan, 7)?.table?.columns.map((c) => c.header),
    ).toEqual(['Risks', 'Mitigants']);
  });

  it('resolves the Goal subsection from the ENTITY_TYPE token', () => {
    const goalHeading = (
      entityType: EOperationPlanEntityType,
      label: string,
    ): string => {
      const plan = materializeTemplate(
        buildDefaultTemplateStructure(),
        ENTITY,
        YEAR,
        entityType,
        label,
        workProgrammes(),
      );
      // Goal is the third subsection (content index 4) of the Overview section.
      return JSON.stringify(sectionByOrder(plan, 1)?.content?.[4].value);
    };

    // Accepted deviation from the legacy adjectival "Departmental / Management
    // Unit / Division Goal" — the ENTITY_TYPE token drives the wording.
    expect(
      goalHeading(EOperationPlanEntityType.DEPARTMENT, 'Department'),
    ).toContain('Department Goal');
    expect(goalHeading(EOperationPlanEntityType.DEPARTMENT, 'Unit')).toContain(
      'Unit Goal',
    );
    expect(
      goalHeading(EOperationPlanEntityType.DIVISION, 'Division'),
    ).toContain('Division Goal');
  });

  it('default structure yields Work-Programmes-only for a Subsidiary', () => {
    const plan = materializeTemplate(
      buildDefaultTemplateStructure(),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.SUBSIDIARY,
      'Subsidiary',
      workProgrammes(),
    );

    const sections = Object.values(plan.sections);
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe('Work Programmes');
    expect(sections[0].workPrograms).toHaveLength(12);
  });
});

describe('materializeTemplate — configurable Work Programmes (AOP-6181)', () => {
  // A template whose Work Programmes element carries configurable pillars.
  const wpTemplate = (pillars: unknown[]): MaterializationTemplate =>
    ({
      opPlanTitleFormat: [{ kind: 'text', value: 'Plan' }],
      sections: [
        {
          uid: 'sec-wp',
          order: 1,
          visibleForSubsidiary: true,
          titleFormat: [{ kind: 'text', value: 'Work Programmes' }],
          items: [
            {
              uid: 'it-wp',
              type: ETemplateItemType.WORK_PROGRAMMES,
              order: 1,
              required: true,
              visibleForSubsidiary: true,
              pillars,
            },
          ],
        },
      ],
    }) as unknown as MaterializationTemplate;

  const pillar = (overrides: Record<string, unknown> = {}) => ({
    uid: 'p1',
    order: 1,
    name: 'Pillar 1',
    tables: [
      {
        uid: 't1',
        order: 1,
        required: false,
        label: [
          { kind: 'text', value: 'to be provided by ' },
          {
            kind: 'token',
            token: ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES,
          },
        ],
        columns: [
          { uid: 'c1', label: 'Initiative', tooltip: 'hint' },
          { uid: 'c2', label: 'Timeline' },
        ],
      },
    ],
    assignedEntities: [
      { id: 7, entityType: EOperationPlanEntityType.DEPARTMENT },
    ],
    ...overrides,
  });

  const run = (pillars: unknown[], names?: Map<string, string>) =>
    materializeTemplate(
      wpTemplate(pillars),
      ENTITY, // id 7
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
      names,
    );

  it('materializes only pillars assigned to the entity', () => {
    const assignedToOther = pillar({
      uid: 'p2',
      name: 'Pillar 2',
      assignedEntities: [
        { id: 999, entityType: EOperationPlanEntityType.DEPARTMENT },
      ],
    });
    const plan = run([pillar(), assignedToOther]);

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    expect(wp).toHaveLength(1);
    expect(wp[0].name).toBe('Pillar 1');
  });

  it('resolves the assigned-entities token in a pillar table label', () => {
    const plan = run([pillar()], new Map([['p1', 'CT4, CT3']]));

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    expect(wp[0].tables[0].label).toBe('to be provided by CT4, CT3');
    // Column header/accessor/tooltip carried through from the template columns.
    expect(wp[0].tables[0].columns[0]).toMatchObject({
      header: 'Initiative',
      accessorKey: 'c1',
      tooltip: 'hint',
    });
    // A column without a tooltip omits the field entirely.
    expect(wp[0].tables[0].columns[1]).not.toHaveProperty('tooltip');
    // The section-uid pass stamps a uid on the seeded row of each pillar table.
    expect(wp[0].tables[0].data[0].uid).toMatch(UUID_V4);
  });

  it('carries per-table required flag onto the materialized pillar', () => {
    const plan = run([
      pillar({
        tables: [
          {
            uid: 't1',
            order: 1,
            required: true,
            label: [{ kind: 'text', value: 'Required table' }],
            columns: [{ uid: 'c1', label: 'Initiative' }],
          },
          {
            uid: 't2',
            order: 2,
            required: false,
            label: [{ kind: 'text', value: 'Optional table' }],
            columns: [{ uid: 'c2', label: 'Timeline' }],
          },
        ],
      }),
    ]);

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    // Both directions pinned: a hardcoded true/false would fail one of these.
    expect(wp[0].tables[0].required).toBe(true);
    expect(wp[0].tables[1].required).toBe(false);
  });

  it('falls back to the legacy hardcoded section when pillars is empty', () => {
    const plan = run([]);

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    expect(wp).toHaveLength(12);
    // Legacy shape — the fixed strategic table, not the configurable `tables[]`.
    expect(wp[0]).toHaveProperty('strategicTable');
    expect(wp[0]).not.toHaveProperty('tables');
  });

  // AC 2.1/2.2: the WP element label becomes the section heading (`subtitle`)
  // shown above the tables in the OP builder — present when set, omitted when
  // the admin removed it.
  it('materializes the WP element label onto the section subtitle', () => {
    const template = wpTemplate([pillar()]);
    (template.sections![0] as any).items[0].label =
      'KEY STRATEGIC INITIATIVES : TIER 1';
    const plan = materializeTemplate(
      template,
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
      new Map([['p1', 'CT4']]),
    );

    expect(plan.sections['sec-wp'].subtitle).toBe(
      'KEY STRATEGIC INITIATIVES : TIER 1',
    );
  });

  it('omits the section subtitle when the WP element label is removed', () => {
    // `pillar()`-based template with no `label` on the WP item.
    const plan = run([pillar()]);
    expect(plan.sections['sec-wp'].subtitle).toBeUndefined();
  });
});
