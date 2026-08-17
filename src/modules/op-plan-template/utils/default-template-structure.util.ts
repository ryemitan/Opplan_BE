import { randomUUID } from 'crypto';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';
import { TemplateItem } from '@modules/op-plan-template/types/template-item.type';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import { buildDefaultTemplateBudget } from '@modules/op-plan-template/utils/default-template-budget.util';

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
 * The canonical default OP-plan template structure — the single source of truth
 * for the migration-seeded templates (AOP-6534). Reproduces the legacy hardcoded
 * prefill (`OperationPlanService.getOpPlanPreFilledFields`) as template sections
 * + items so that, once materialized (`materializeTemplate`), a 2024/2025/2026 OP
 * is structurally identical to the pre-template era.
 *
 * Two intentional deviations from the legacy literal (see the AOP-6534 design):
 *  - the Overview "Goal" subsection resolves from the `ENTITY_TYPE` token
 *    ("Department Goal" / "Unit Goal" / "Division Goal"), not the legacy
 *    adjectival "Departmental" / "Management Unit" / "Division Goal" — current
 *    title tokens cannot express the adjectival forms;
 *  - the Budget element is seeded from `buildDefaultTemplateBudget()` (the new
 *    template budget spec, AOP-1511), not the legacy `buildDefaultBudgetTree()`.
 *
 * Fresh uids are stamped on every section and item on each call, so separate
 * template documents (Standard + one per year) never share identities.
 */
export const buildDefaultTemplateStructure = (): DefaultTemplateStructure => {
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
    // §6 — Budget (AOP-1511 spec; incompatible with subsidiary OPs).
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
          categories: buildDefaultTemplateBudget(),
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
