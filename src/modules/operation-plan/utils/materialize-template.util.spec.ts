import { EBudgetCategoryKind } from '../../../common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '../../../common/enums/operation-plan.enum';
import { ESectionContentType } from '../../../common/enums/operation-plan.enum';
import { ETemplateItemType } from '../../op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '../../op-plan-template/enums/template-title-token.enum';
import { FIRST_TEMPLATE_YEAR } from '../../op-plan-template/op-plan-template.constants';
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
// A pre-template planning year: its seeded template carries pillars for the
// builder, but materialization keeps the legacy hardcoded block (AOP-7079).
const LEGACY_YEAR = 2026;
/** Pillar names for the default blueprint — one per seeded work programme. */
const WORK_PROGRAMME_NAMES = [
  'Pillar 1',
  'Pillar 2',
  'Pillar 3',
  'Pillar 4',
  'Objective 5',
  'Objective 6',
  'Objective 7',
  'Objective 8',
  'Objective 9',
  'Objective 10',
  'DIGITAL BUSINESS',
  'AFREXIMBANK SUBSIDIARIES',
];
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

  it('maps narrative items to content and a table item to tables[]', () => {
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
    expect(risks.tables?.[0].columns.map((c) => c.accessorKey)).toEqual([
      'r-c1',
      'r-c2',
    ]);
    expect(risks.tables?.[0].data).toHaveLength(1);
    // The legacy single-table field is no longer written — `tables[]` is the
    // only place a materialized table lands (AOP-6971).
    expect(risks.table).toBeUndefined();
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
    // sec-wp holds a Work Programmes element flagged `required` by a legacy
    // template — never stamped, because the element has no element-level
    // mandatory setting (AOP-6978); requiredness lives on the pillar tables.
    expect(plan.sections['sec-wp'].requiredParts).toBeUndefined();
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

// AOP-6971: a template section may hold several Table elements. They used to
// collapse into the single `table` field — whichever came last silently won —
// so every other table vanished from the OP builder.
describe('materializeTemplate — multiple tables in one section', () => {
  const tableItem = (overrides: Record<string, unknown>) => ({
    type: ETemplateItemType.TABLE,
    visibleForSubsidiary: false,
    ...overrides,
  });

  const multiTableTemplate = (
    items: Record<string, unknown>[],
  ): MaterializationTemplate =>
    ({
      opPlanTitleFormat: [{ kind: 'text', value: 'Plan' }],
      sections: [
        {
          uid: 'sec-tables',
          order: 1,
          visibleForSubsidiary: false,
          titleFormat: [{ kind: 'text', value: 'Tables' }],
          items,
        },
      ],
    }) as MaterializationTemplate;

  const run = (items: Record<string, unknown>[]) =>
    materializeTemplate(
      multiTableTemplate(items),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    ).sections['sec-tables'];

  const optionalThenMandatory = [
    tableItem({
      uid: 'tbl-optional',
      order: 1,
      label: 'Optional Table',
      required: false,
      columns: [{ uid: 'c-opt', label: 'Optional column' }],
    }),
    tableItem({
      uid: 'tbl-mandatory',
      order: 2,
      label: 'Mandatory Table',
      required: true,
      columns: [{ uid: 'c-req', label: 'Mandatory column' }],
    }),
  ];

  it('keeps every table, in item order, with its label and required flag', () => {
    const section = run(optionalThenMandatory);

    expect(section.tables).toHaveLength(2);
    expect(section.tables?.map((table) => table.label)).toEqual([
      'Optional Table',
      'Mandatory Table',
    ]);
    expect(section.tables?.map((table) => table.required)).toEqual([
      false,
      true,
    ]);
    // Each table keeps its own columns — the regression collapsed both into one.
    expect(
      section.tables?.map((table) =>
        table.columns.map((column) => column.accessorKey),
      ),
    ).toEqual([['c-opt'], ['c-req']]);
    // Every table is seeded with one empty row, as the single-table path is.
    expect(section.tables?.map((table) => table.data.length)).toEqual([1, 1]);
  });

  it('seeds each table uid from its template element', () => {
    const section = run(optionalThenMandatory);

    expect(section.tables?.map((table) => table.uid)).toEqual([
      'tbl-optional',
      'tbl-mandatory',
    ]);
  });

  it('does not write the legacy `table` field at all', () => {
    const section = run(optionalThenMandatory);

    // Pre-fix, each table overwrote this single field and the last one won.
    // `tables[]` is now the only place a table is written; `table` survives on
    // the schema purely so historical documents keep rendering.
    expect(section.table).toBeUndefined();
  });

  it('tags the Risks & Mitigants table by kind so it stays distinguishable', () => {
    const section = run([
      tableItem({
        uid: 'tbl-plain',
        order: 1,
        label: 'Plain',
        required: false,
        columns: [{ uid: 'c-1', label: 'One' }],
      }),
      tableItem({
        uid: 'tbl-risks',
        type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
        order: 2,
        label: 'Risks',
        required: false,
        columns: [{ uid: 'c-2', label: 'Two' }],
      }),
    ]);

    expect(section.tables?.map((table) => table.kind)).toEqual([
      'table',
      'risksMitigants',
    ]);
  });

  it('omits the label when the admin left it blank', () => {
    const section = run([
      tableItem({
        uid: 'tbl-only',
        order: 1,
        required: false,
        columns: [{ uid: 'c-1', label: 'One' }],
      }),
    ]);

    expect(section.tables?.[0]).not.toHaveProperty('label');
  });

  it('does not repeat the table type in requiredParts', () => {
    const section = run([
      tableItem({
        uid: 'tbl-a',
        order: 1,
        label: 'A',
        required: true,
        columns: [{ uid: 'c-1', label: 'One' }],
      }),
      tableItem({
        uid: 'tbl-b',
        order: 2,
        label: 'B',
        required: true,
        columns: [{ uid: 'c-2', label: 'Two' }],
      }),
    ]);

    expect(section.requiredParts).toEqual([ETemplateItemType.TABLE]);
  });

  it('materializes a single-table section through tables[] too', () => {
    const section = run([
      tableItem({
        uid: 'tbl-only',
        order: 1,
        label: 'Only',
        required: false,
        columns: [{ uid: 'c-1', label: 'One' }],
      }),
    ]);

    expect(section.tables).toHaveLength(1);
    expect(
      section.tables?.[0].columns.map((column) => column.accessorKey),
    ).toEqual(['c-1']);
    expect(section.table).toBeUndefined();
  });
});

describe('materializeTemplate — named element labels (AOP-6968)', () => {
  const labelTemplate = (
    items: Record<string, unknown>[],
  ): MaterializationTemplate =>
    ({
      opPlanTitleFormat: [{ kind: 'text', value: 'Plan' }],
      sections: [
        {
          uid: 'sec-labelled',
          order: 1,
          visibleForSubsidiary: false,
          titleFormat: [{ kind: 'text', value: 'Labelled' }],
          items,
        },
      ],
    }) as MaterializationTemplate;

  const run = (items: Record<string, unknown>[]) =>
    materializeTemplate(
      labelTemplate(items),
      ENTITY,
      YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    ).sections['sec-labelled'];

  const keyProcesses = (label?: string) => ({
    uid: 'it-kp',
    type: ETemplateItemType.KEY_PROCESSES,
    order: 1,
    required: true,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
    columns: [{ uid: 'kp-c1', label: 'Step', mandatory: true }],
  });

  const manpower = (label?: string) => ({
    uid: 'it-manpower',
    type: ETemplateItemType.MANPOWER_TABLE,
    order: 2,
    required: true,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
    columns: [
      {
        uid: 'mp-c1',
        label: '{Organization Entity Short Name}',
        mandatory: true,
      },
      { uid: 'mp-c2', label: 'Head count', mandatory: false },
    ],
  });

  const budget = (label?: string) => ({
    uid: 'it-budget',
    type: ETemplateItemType.BUDGET,
    order: 3,
    required: true,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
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
  });

  const textArea = (label?: string) => ({
    uid: 'it-text',
    type: ETemplateItemType.TEXT_AREA,
    order: 4,
    required: false,
    visibleForSubsidiary: false,
    ...(label === undefined ? {} : { label }),
    predefinedText: [{ kind: 'text', value: 'Body' }],
  });

  it('carries the admin-entered label onto every named element', () => {
    const section = run([
      keyProcesses('Core Processes'),
      manpower('Staffing'),
      budget('Financials'),
      textArea('Executive Summary'),
    ]);

    expect(section.keyProcessesTable?.label).toBe('Core Processes');
    expect(section.manpowerTable?.label).toBe('Staffing');
    expect(section.budgetData?.label).toBe('Financials');
    expect(section.content?.[0].label).toBe('Executive Summary');
  });

  it('omits every label the admin left blank', () => {
    const section = run([keyProcesses(), manpower(), budget(), textArea()]);

    // Omitted, not defaulted: the builder renders no heading at all rather than
    // the element's generic name, which is the bug this fixes.
    expect(section.keyProcessesTable).not.toHaveProperty('label');
    expect(section.manpowerTable).not.toHaveProperty('label');
    expect(section.budgetData).not.toHaveProperty('label');
    expect(section.content?.[0]).not.toHaveProperty('label');
  });

  it('carries the Manpower columns the template defines, raw', () => {
    const section = run([manpower('Staffing')]);

    // Rows still start empty — only the column definition is materialized. The
    // dynamic token stays unresolved: the FE substitutes it at render time, as
    // it does on the template itself.
    expect(section.manpower).toEqual([]);
    expect(section.manpowerTable?.columns).toEqual([
      {
        uid: 'mp-c1',
        label: '{Organization Entity Short Name}',
        mandatory: true,
      },
      { uid: 'mp-c2', label: 'Head count', mandatory: false },
    ]);
  });

  it('leaves a Subsection without a label — its heading is its own value', () => {
    const section = run([
      {
        uid: 'it-sub',
        type: ETemplateItemType.SUBSECTION,
        order: 1,
        required: false,
        visibleForSubsidiary: false,
        label: 'Ignored builder-side name',
        predefinedText: [{ kind: 'text', value: 'Mission' }],
      },
    ]);

    expect(section.content?.[0].type).toBe(ESectionContentType.SUBSECTION);
    expect(section.content?.[0]).not.toHaveProperty('label');
  });
});

describe('materializeTemplate with the default template structure', () => {
  const sectionByOrder = (
    plan: ReturnType<typeof materializeTemplate>,
    order: number,
  ) => Object.values(plan.sections).find((section) => section.order === order);

  it('default structure reproduces the legacy Department OP structure', () => {
    const plan = materializeTemplate(
      {
        ...buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES),
        year: LEGACY_YEAR,
      },
      ENTITY,
      LEGACY_YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
    );

    expect(plan.title).toBe(
      'Treasury and Markets Department (TRME) 2026 Operational Plan',
    );

    // Seven sections, in legacy order, with the legacy titles.
    expect(Object.values(plan.sections)).toHaveLength(7);
    expect(
      [1, 2, 3, 4, 5, 6, 7].map((o) => sectionByOrder(plan, o)?.title),
    ).toEqual([
      'Overview of the TRME Department',
      'Work Programmes',
      'TRME Collaboration and Synergies across the Bank',
      "TRME's Operational Plan for 2026",
      "Manpower Resources needed to support TRME's 2026 Operational Plan",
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
      sectionByOrder(plan, 7)?.tables?.[0].columns.map((c) => c.header),
    ).toEqual(['Risks', 'Mitigants']);
  });

  it('resolves the Goal subsection from the ENTITY_TYPE token', () => {
    const goalHeading = (
      entityType: EOperationPlanEntityType,
      label: string,
    ): string => {
      const plan = materializeTemplate(
        buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES),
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
      {
        ...buildDefaultTemplateStructure(WORK_PROGRAMME_NAMES),
        year: LEGACY_YEAR,
      },
      ENTITY,
      LEGACY_YEAR,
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
  const wpTemplate = (
    pillars: unknown[],
    year?: number,
  ): MaterializationTemplate =>
    ({
      ...(year === undefined ? {} : { year }),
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

  const run = (pillars: unknown[], names?: Map<string, string>, year = YEAR) =>
    materializeTemplate(
      wpTemplate(pillars, year),
      ENTITY, // id 7
      year,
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
    // No configurable marker on the legacy branch, so a legacy plan keeps
    // reading as legacy.
    expect(plan.sections['sec-wp']).not.toHaveProperty(
      'workProgramsConfigurable',
    );
  });

  // AOP-7079: the seeded 2024–2026 templates carry pillars so the template
  // builder has something to render, but those pillars are unassigned by design
  // and the legacy-year OP document must stay identical to the pre-template era,
  // so the year — not the payload — decides the branch for them.
  it('keeps the legacy hardcoded section for a legacy-year template despite pillars', () => {
    const plan = run([pillar()], new Map([['p1', 'CT4']]), LEGACY_YEAR);

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    expect(wp).toHaveLength(12);
    expect(wp[0]).toHaveProperty('strategicTable');
    expect(wp[0]).not.toHaveProperty('tables');
    expect(plan.sections['sec-wp']).not.toHaveProperty(
      'workProgramsConfigurable',
    );
  });

  it('uses the configurable pillars for a FIRST_TEMPLATE_YEAR template', () => {
    const plan = run([pillar()], new Map([['p1', 'CT4']]), FIRST_TEMPLATE_YEAR);

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    expect(wp).toHaveLength(1);
    expect(wp[0].name).toBe('Pillar 1');
    expect(plan.sections['sec-wp'].workProgramsConfigurable).toBe(true);
  });

  it('uses the configurable pillars for a yearless template previewed in a legacy year', () => {
    // The preview flow has no template year to resolve tokens with, so it passes
    // the calendar year — which must not drag an Unpublished template (the
    // Standard Template) onto the legacy branch.
    const plan = materializeTemplate(
      wpTemplate([pillar()]),
      ENTITY,
      LEGACY_YEAR,
      EOperationPlanEntityType.DEPARTMENT,
      'Department',
      workProgrammes(),
      new Map([['p1', 'CT4']]),
    );

    const wp = plan.sections['sec-wp'].workPrograms as any[];
    expect(wp).toHaveLength(1);
    expect(wp[0].name).toBe('Pillar 1');
    expect(plan.sections['sec-wp'].workProgramsConfigurable).toBe(true);
  });

  // AOP-6977: the marker is what tells a template-driven Work Programmes
  // element from the legacy one, and the empty-list case is the whole reason it
  // exists — pillar `tables[]` cannot say "configurable" when there are no
  // pillars to carry them.
  it('marks the section as configurable when the template carries pillars', () => {
    const plan = run([pillar()]);

    expect(plan.sections['sec-wp'].workProgramsConfigurable).toBe(true);
  });

  it('marks the section as configurable even when the entity is assigned to no pillar', () => {
    const plan = run([
      pillar({
        assignedEntities: [
          { id: 999, entityType: EOperationPlanEntityType.DEPARTMENT },
        ],
      }),
    ]);

    expect(plan.sections['sec-wp'].workPrograms).toEqual([]);
    expect(plan.sections['sec-wp'].workProgramsConfigurable).toBe(true);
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
