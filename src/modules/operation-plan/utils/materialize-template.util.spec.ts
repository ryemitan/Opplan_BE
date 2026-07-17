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
});
