import { TSectionTableKind as TTableKind } from '@common/database/schemas/table.schema';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import { MaterializationTemplate } from '@modules/operation-plan/utils/materialize-template.util';

/** One Subsection/Text Area slot a template defines within a section. */
export interface IContentSlotRef {
  /**
   * Whether the template item carries configured predefined text. Only
   * meaningful on the TARGET side (predefined text wins over copied content,
   * AC 4.2.1); recorded truthfully on the source side but unused there.
   */
  hasPredefinedText: boolean;
}

/** What the section's first table holds, per the owning template item. */
export type TSectionTableKind = TTableKind | null;

/**
 * The per-section structure facts the copy mapper needs and the plan document
 * itself cannot express: which content entries are template-defined (vs
 * user-added via "+ Add Field"), which of them carry predefined text, and
 * whether the section's first table is a plain custom table or the Risks &
 * Mitigants table (both materialize into the same `Section.table` field, so
 * only the template can tell them apart).
 */
export interface ISectionStructureRef {
  /** Template-defined Subsection slots, in item order. */
  subsectionSlots: IContentSlotRef[];
  /** Template-defined Text Area (plan-side `description`) slots, in item order. */
  descriptionSlots: IContentSlotRef[];
  tableKind: TSectionTableKind;
}

/**
 * Keyed by template section uid for template-era plans (looked up via the OP
 * section's `templateSectionUid`), or by the legacy map key (`section1`…) for
 * legacy plans. Sections without a reference entry are excluded from
 * positional mapping entirely.
 */
export type TStructureReference = Map<string, ISectionStructureRef>;

/**
 * "Configured predefined text" = at least one segment that is a variable token
 * or carries non-empty text. An empty plain-text segment does not count.
 */
const hasConfiguredText = (format?: TitleFormat | null): boolean =>
  (format ?? []).some(
    (segment) =>
      segment.kind === 'token' ||
      (segment.kind === 'text' && segment.value.trim().length > 0),
  );

const byOrder = <T extends { order: number }>(a: T, b: T): number =>
  a.order - b.order;

/**
 * Builds the structure reference for a template, mirroring materialization
 * exactly (same subsidiary visibility filter, same item ordering — see
 * `materializeTemplate`) so the reference's slots pair 1:1, in order, with the
 * content entries a plan materialized from this template carries.
 */
export const buildTemplateStructureReference = (
  template: MaterializationTemplate,
  isSubsidiary: boolean,
): TStructureReference => {
  const reference: TStructureReference = new Map();

  for (const templateSection of template.sections ?? []) {
    if (isSubsidiary && !templateSection.visibleForSubsidiary) {
      continue;
    }

    const items = [...(templateSection.items ?? [])]
      .filter((item) => !isSubsidiary || item.visibleForSubsidiary)
      .sort(byOrder);

    const sectionRef: ISectionStructureRef = {
      subsectionSlots: [],
      descriptionSlots: [],
      tableKind: null,
    };

    for (const item of items) {
      switch (item.type) {
        case ETemplateItemType.SUBSECTION:
          sectionRef.subsectionSlots.push({
            hasPredefinedText: hasConfiguredText(item.predefinedText),
          });
          break;
        case ETemplateItemType.TEXT_AREA:
          sectionRef.descriptionSlots.push({
            hasPredefinedText: hasConfiguredText(item.predefinedText),
          });
          break;
        // First table wins, mirroring materialization stamping `section.table`
        // from the first table item (AOP-6971). Sections holding two or more
        // tables keep the rest in `tables[]`, which positional copy does not
        // pair on.
        case ETemplateItemType.TABLE:
          sectionRef.tableKind ??= 'table';
          break;
        case ETemplateItemType.RISKS_MITIGANTS_TABLE:
          sectionRef.tableKind ??= 'risksMitigants';
          break;
        default:
          break;
      }
    }

    reference.set(templateSection.uid, sectionRef);
  }

  return reference;
};

const slot = (hasPredefinedText: boolean): IContentSlotRef => ({
  hasPredefinedText,
});

/**
 * The implicit "template" of legacy plans (`templateId: null`), hand-derived
 * from `OperationPlanService.getOpPlanPreFilledFields` — the frozen hardcoded
 * structure every legacy plan was created with (template-era `create` is the
 * only live create path, so this cannot drift):
 *
 *  - `section1` — overview: 3 predefined Subsection headings (Mission,
 *    Structure and Governance, Goal), each followed by an empty Description;
 *  - `section2` — Work Programmes (no content; also the ONLY section of a
 *    legacy Subsidiary plan);
 *  - `section3` — Key Processes table (its own `keyProcessesTable` field, not
 *    the generic `table`);
 *  - `section4` — OP Plan Elements (`entities`);
 *  - `section6` — Manpower: 1 predefined Subsection ("Required Manpower") + 1
 *    empty Description;
 *  - `section7` — Budget (empty `content`);
 *  - `section8` — Risks and Mitigants (`table` field).
 *
 * The deprecated `section5` ("Alignment of Strategic Objectives" free text,
 * removed from the prefill and deleted on copy by AOP-1214) is intentionally
 * absent: a legacy source section with no reference entry is excluded from
 * positional mapping, so its content can neither shift section pairing nor
 * leak into a new plan.
 */
export const LEGACY_STRUCTURE_REFERENCE: TStructureReference = new Map([
  [
    'section1',
    {
      subsectionSlots: [slot(true), slot(true), slot(true)],
      descriptionSlots: [slot(false), slot(false), slot(false)],
      tableKind: null,
    },
  ],
  ['section2', { subsectionSlots: [], descriptionSlots: [], tableKind: null }],
  ['section3', { subsectionSlots: [], descriptionSlots: [], tableKind: null }],
  ['section4', { subsectionSlots: [], descriptionSlots: [], tableKind: null }],
  [
    'section6',
    {
      subsectionSlots: [slot(true)],
      descriptionSlots: [slot(false)],
      tableKind: null,
    },
  ],
  ['section7', { subsectionSlots: [], descriptionSlots: [], tableKind: null }],
  [
    'section8',
    {
      subsectionSlots: [],
      descriptionSlots: [],
      tableKind: 'risksMitigants' as TSectionTableKind,
    },
  ],
]);
