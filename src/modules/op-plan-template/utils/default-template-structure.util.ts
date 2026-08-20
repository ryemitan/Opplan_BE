import { randomUUID } from 'crypto';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';
import {
  TemplateItem,
  WorkProgrammePillar,
  WorkProgrammePillarColumn,
  WorkProgrammePillarTable,
} from '@modules/op-plan-template/types/template-item.type';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import { buildLegacyTemplateBudget } from '@modules/op-plan-template/utils/legacy-template-budget.util';

/**
 * A section of the default template structure, in the same loose-but-typed shape
 * `OpPlanTemplateService.createSection` persists — `{ uid, titleFormat, order,
 * visibleForSubsidiary, items }`. Kept local (not imported from the
 * `operation-plan` module's `MaterializationTemplateSection`) so the builder has
 * no upward dependency on the OP module; the shape is structurally compatible
 * with materialization's typed view.
 */
export interface DefaultTemplateSection {
  uid: string;
  titleFormat: TitleFormat;
  order: number;
  visibleForSubsidiary: boolean;
  items: TemplateItem[];
}

export interface DefaultTemplateStructure {
  opPlanTitleFormat: TitleFormat;
  sections: DefaultTemplateSection[];
}

/**
 * The Manpower Table's Division/Department column header (AOP-7080). A plain
 * literal — unlike its neighbours it carries no `{...}` token, so it renders
 * verbatim. Exported because the backfill DCR matches stored columns against it
 * to decide whether a template already has the column.
 */
export const MANPOWER_DIVISION_DEPARTMENT_COLUMN_LABEL = 'Division/Department';

const text = (value: string): TitleFormat[number] => ({ kind: 'text', value });
const token = (t: ETemplateTitleToken): TitleFormat[number] => ({
  kind: 'token',
  token: t,
});

/**
 * A Subsection Name element carrying its heading in `predefinedText` (the only
 * field materialization reads — `label` is the builder-side name and is left
 * unset). Not marked required — these are prefilled structure, not mandatory
 * input, matching the legacy headings.
 */
const subsection = (
  order: number,
  predefinedText: TitleFormat,
): TemplateItem => ({
  uid: randomUUID(),
  type: ETemplateItemType.SUBSECTION,
  order,
  required: false,
  visibleForSubsidiary: false,
  predefinedText,
});

/**
 * A Text Area element with no predefined body — materializes to an empty
 * description, byte-identical to the legacy DESCRIPTION blocks. `label` is
 * required by the type; a generic "Description" is used (materialization ignores
 * it, and there is no legacy equivalent to reproduce).
 */
const textArea = (order: number): TemplateItem => ({
  uid: randomUUID(),
  type: ETemplateItemType.TEXT_AREA,
  order,
  label: 'Description',
  required: false,
  visibleForSubsidiary: false,
  predefinedText: [],
});

/**
 * The legacy Work Programmes tables, reproduced as configurable pillar tables.
 *
 * The legacy hardcoded block (`buildWorkProgrammesSection` in the operation-plan
 * module) gave every work programme a Strategic Initiatives table and a New
 * Products table, plus — for Pillar 4 only — a Funding Strategies table, and the
 * OP builder rendered their headers and column tooltips from hardcoded FE
 * copy. The configurable element (AOP-6181) carries all of that as data, so the
 * seeded templates spell it out here.
 */
const STRATEGIC_TABLE_TITLE = 'Strategic Initiatives and Activities';
const STRATEGIC_TABLE_TITLE_PILLAR_4 =
  'Strategic Initiatives, Activities, Funding strategies, Equity mobilisation plan';
const FUNDING_STRATEGIES_TABLE_TITLE = 'Funding Strategies for the year (TRMA)';
const NEW_PRODUCTS_TABLE_TITLE = 'New Products Proposed (if any):';

/**
 * The 4th work programme (index 3) is Pillar 4 — it uses the extended strategic
 * title and additionally carries a funding-strategies table. Positional exactly
 * as the legacy builder's `PILLAR_4_INDEX`, kept local so this builder keeps no
 * dependency on the operation-plan module.
 */
const PILLAR_4_INDEX = 3;

const pillarColumn = (
  label: string,
  tooltip?: string,
): WorkProgrammePillarColumn => ({
  uid: randomUUID(),
  label,
  ...(tooltip ? { tooltip } : {}),
});

/**
 * The four columns the Strategic and Funding Strategies tables share, tooltips
 * included — the legacy FE copy (`workProgram.columns.*`) turned into data.
 * Rebuilt per call: every column needs its own uid (uids are unique across the
 * whole element).
 */
const sharedActivityColumns = (): WorkProgrammePillarColumn[] => [
  pillarColumn(
    'Detailed description and background to the initiative',
    'if an existing activity or initiative, please also include updates and ' +
      'achievements over the past year',
  ),
  pillarColumn(
    'Specific activities involved',
    'For strategic initiatives involving several activities',
  ),
  pillarColumn(
    'Measurable targets',
    'In case of multiple activities, please list for each',
  ),
  pillarColumn(
    'Timeline for achievement within the year',
    'For each listed activity and target',
  ),
];

/**
 * A pillar table. `label` is a TitleFormat so the Strategic table can embed the
 * `ASSIGNED_ENTITY_SHORT_NAMES` token, reproducing the legacy
 * "<title>: to be provided by <short names>" heading. Not marked required — the
 * legacy tables had no "≥1 row before submit" rule.
 */
const pillarTable = (
  order: number,
  label: TitleFormat,
  columns: WorkProgrammePillarColumn[],
): WorkProgrammePillarTable => ({
  uid: randomUUID(),
  order,
  label,
  required: false,
  columns,
});

/** "<title>: to be provided by {ASSIGNED_ENTITY_SHORT_NAMES}". */
const providedByLabel = (title: string): TitleFormat => [
  text(`${title}: to be provided by `),
  token(ETemplateTitleToken.ASSIGNED_ENTITY_SHORT_NAMES),
];

/**
 * The default Work Programmes pillars — one per organizational work programme,
 * in `work_program` id order, each carrying the legacy table set (AOP-7079).
 *
 * `names` comes from the PG `work_program` rows rather than a literal list, so a
 * work programme renamed or added through Manage Work Programmes (AOP-6868) is
 * reflected. `assignedEntities` is left empty on every pillar: assignment
 * defaults to none (AOP-6181 AC 5.3) and, for the legacy-year templates, OP
 * creation ignores the pillars entirely (materialization keeps the hardcoded
 * block for years before `FIRST_TEMPLATE_YEAR`).
 */
export const buildDefaultWorkProgrammePillars = (
  names: string[],
): WorkProgrammePillar[] =>
  names.map((name, index) => {
    const isPillar4 = index === PILLAR_4_INDEX;
    const tables: WorkProgrammePillarTable[] = [
      pillarTable(
        1,
        providedByLabel(
          isPillar4 ? STRATEGIC_TABLE_TITLE_PILLAR_4 : STRATEGIC_TABLE_TITLE,
        ),
        [
          pillarColumn('Strategic Initiative OR Activity to be implemented'),
          ...sharedActivityColumns(),
        ],
      ),
    ];

    if (isPillar4) {
      // The legacy funding-strategies table had no heading of its own — it sat
      // under the Strategic table's. A pillar table label is mandatory at
      // publish time, so it takes its first column's name.
      tables.push(
        pillarTable(
          tables.length + 1,
          [text(FUNDING_STRATEGIES_TABLE_TITLE)],
          [
            pillarColumn(FUNDING_STRATEGIES_TABLE_TITLE),
            ...sharedActivityColumns(),
          ],
        ),
      );
    }

    tables.push(
      pillarTable(
        tables.length + 1,
        [text(NEW_PRODUCTS_TABLE_TITLE)],
        [
          pillarColumn('Proposed Product'),
          pillarColumn('Brief Description'),
          pillarColumn('Implementation Timeline'),
        ],
      ),
    );

    return {
      uid: randomUUID(),
      order: index + 1,
      name,
      tables,
      assignedEntities: [],
    };
  });

/**
 * The canonical default OP-plan template structure — the single source of truth
 * for the migration-seeded templates (AOP-6534). Reproduces the legacy hardcoded
 * prefill (`OperationPlanService.getOpPlanPreFilledFields`) as template sections
 * + items so that, once materialized (`materializeTemplate`), a 2024/2025/2026 OP
 * is structurally identical to the pre-template era.
 *
 * Deviations from the legacy literal:
 *  - the Overview "Goal" subsection resolves from the `ENTITY_TYPE` token
 *    ("Department Goal" / "Unit Goal" / "Division Goal"), not the legacy
 *    adjectival "Departmental" / "Management Unit" / "Division Goal" — current
 *    title tokens cannot express the adjectival forms (AOP-6534 design);
 *  - the Work Programmes element carries configurable pillars (AOP-7079) so the
 *    template builder has a structure to render. Materialization ignores them for
 *    the legacy years and keeps the hardcoded block, so OP parity is unaffected.
 *
 * The Budget element is **not** one of them: it is seeded from
 * `buildLegacyTemplateBudget()`, the legacy structure. The AOP-6534 design read
 * AOP-1511 as putting the budget outside parity, but that story's AC #5 is the
 * default for a Budget element an admin *adds*, while its Migration section
 * governs the migrated years and keeps their fields unchanged (AOP-7081).
 *
 * Fresh uids are stamped on every section and item on each call, so separate
 * template documents (Standard + one per year) never share identities.
 *
 * `workProgrammeNames` seeds the Work Programmes element's pillars (AOP-7079) —
 * the organizational work programmes in `work_program` id order, which callers
 * read from PG. An empty list leaves the element with no pillars, which renders
 * as an empty section in the builder and fails publish validation, so callers
 * are expected to pass the real set.
 */
export const buildDefaultTemplateStructure = (
  workProgrammeNames: string[],
): DefaultTemplateStructure => {
  const sections: DefaultTemplateSection[] = [
    // §1 — Overview: three subsection/description pairs.
    {
      uid: randomUUID(),
      order: 1,
      visibleForSubsidiary: false,
      titleFormat: [
        text('Overview of the '),
        token(ETemplateTitleToken.ORG_SHORT_NAME),
        text(' '),
        token(ETemplateTitleToken.ENTITY_TYPE),
      ],
      items: [
        subsection(1, [
          token(ETemplateTitleToken.ORG_SHORT_NAME),
          text(' Mission'),
        ]),
        textArea(2),
        subsection(3, [
          token(ETemplateTitleToken.ORG_SHORT_NAME),
          text(' Structure and Governance'),
        ]),
        textArea(4),
        subsection(5, [token(ETemplateTitleToken.ENTITY_TYPE), text(' Goal')]),
        textArea(6),
      ],
    },
    // §2 — Work Programmes (the only subsidiary-visible section).
    {
      uid: randomUUID(),
      order: 2,
      visibleForSubsidiary: true,
      titleFormat: [text('Work Programmes')],
      items: [
        {
          uid: randomUUID(),
          type: ETemplateItemType.WORK_PROGRAMMES,
          order: 1,
          // Default element label (AC 2.1) — matches the legacy hardcoded
          // header; the admin may edit or remove it (AOP-6181).
          label:
            'KEY STRATEGIC INITIATIVES & ACTIVITIES (AT THE CORPORATE LEVEL) ' +
            'UNDER THE RELEVANT STRATEGIC PILLARS/OBJECTIVES: TIER 1',
          // No `required`: the element has no mandatory/optional setting
          // (AOP-6978) — it is configured per pillar table instead.
          visibleForSubsidiary: true,
          pillars: buildDefaultWorkProgrammePillars(workProgrammeNames),
        },
      ],
    },
    // §3 — Collaboration: Key Processes table.
    {
      uid: randomUUID(),
      order: 3,
      visibleForSubsidiary: false,
      titleFormat: [
        token(ETemplateTitleToken.ORG_SHORT_NAME),
        text(' Collaboration and Synergies across the Bank'),
      ],
      items: [
        {
          uid: randomUUID(),
          type: ETemplateItemType.KEY_PROCESSES,
          order: 1,
          required: true,
          visibleForSubsidiary: false,
          columns: [
            { uid: randomUUID(), label: 'Key Processes', mandatory: true },
            { uid: randomUUID(), label: 'Outcomes', mandatory: false },
            { uid: randomUUID(), label: 'Deliverables', mandatory: true },
            { uid: randomUUID(), label: 'Primary Customers', mandatory: true },
          ],
        },
      ],
    },
    // §4 — Operational Plan for {year}: OP Plan Elements.
    {
      uid: randomUUID(),
      order: 4,
      visibleForSubsidiary: false,
      titleFormat: [
        token(ETemplateTitleToken.ORG_SHORT_NAME),
        text("'s Operational Plan for "),
        token(ETemplateTitleToken.CURRENT_YEAR),
      ],
      items: [
        {
          uid: randomUUID(),
          type: ETemplateItemType.OP_PLAN_ELEMENTS,
          order: 1,
          required: true,
          visibleForSubsidiary: false,
        },
      ],
    },
    // §5 — Manpower Resources: a Required Manpower subsection/description pair
    // plus the Manpower table.
    {
      uid: randomUUID(),
      order: 5,
      visibleForSubsidiary: false,
      titleFormat: [
        text('Manpower Resources needed to support '),
        token(ETemplateTitleToken.ORG_SHORT_NAME),
        text("'s "),
        token(ETemplateTitleToken.CURRENT_YEAR),
        text(' Operational Plan'),
      ],
      items: [
        subsection(1, [text('Required Manpower')]),
        textArea(2),
        {
          uid: randomUUID(),
          type: ETemplateItemType.MANPOWER_TABLE,
          order: 3,
          required: true,
          visibleForSubsidiary: false,
          columns: [
            {
              uid: randomUUID(),
              label: '{Organization Entity Short Name}',
              mandatory: true,
            },
            // The unit's parent Division/Department, second in the legacy
            // hardcoded table and carried over here (AOP-7080). The builder
            // fills it from the manpower unit's association.
            {
              uid: randomUUID(),
              label: MANPOWER_DIVISION_DEPARTMENT_COLUMN_LABEL,
              mandatory: true,
            },
            {
              uid: randomUUID(),
              label: 'Current Staff {OP Year-1}',
              mandatory: true,
            },
            { uid: randomUUID(), label: 'Total {OP Year-1}', mandatory: true },
            {
              uid: randomUUID(),
              label: 'Required Additional {OP Year}',
              mandatory: true,
            },
            {
              uid: randomUUID(),
              label: 'Total Required Additional {OP Year}',
              mandatory: true,
            },
            { uid: randomUUID(), label: 'Total {OP Year}', mandatory: true },
          ],
        },
      ],
    },
    // §6 — Budget (incompatible with subsidiary OPs). Built from the legacy
    // structure, not the product's clean default: AOP-1511's Migration section
    // keeps the 2024-2026 fields unchanged and only splits the categories in
    // three, so a migrated template has to reproduce what the plans carry
    // (AOP-7081).
    {
      uid: randomUUID(),
      order: 6,
      visibleForSubsidiary: false,
      titleFormat: [text('Budget')],
      items: [
        {
          uid: randomUUID(),
          type: ETemplateItemType.BUDGET,
          order: 1,
          required: true,
          visibleForSubsidiary: false,
          categories: buildLegacyTemplateBudget(),
        },
      ],
    },
    // §7 — Risks and Mitigants.
    {
      uid: randomUUID(),
      order: 7,
      visibleForSubsidiary: false,
      titleFormat: [text('Risks and Mitigants')],
      items: [
        {
          uid: randomUUID(),
          type: ETemplateItemType.RISKS_MITIGANTS_TABLE,
          order: 1,
          required: false,
          visibleForSubsidiary: false,
          columns: [
            { uid: randomUUID(), label: 'Risks', mandatory: true },
            { uid: randomUUID(), label: 'Mitigants', mandatory: true },
          ],
        },
      ],
    },
  ];

  return {
    opPlanTitleFormat: [
      token(ETemplateTitleToken.ORG_FULL_NAME),
      text(' '),
      token(ETemplateTitleToken.ENTITY_TYPE),
      text(' ('),
      token(ETemplateTitleToken.ORG_SHORT_NAME),
      text(') '),
      token(ETemplateTitleToken.CURRENT_YEAR),
      text(' Operational Plan'),
    ],
    sections,
  };
};
