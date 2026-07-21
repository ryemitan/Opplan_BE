import { Table } from '@common/database/schemas/table.schema';
import {
  EOperationPlanEntityType,
  ESectionContentType,
} from '@common/enums/operation-plan.enum';
import {
  createDescriptionObject,
  createEmptyRichText,
  createIncludedChildrenStyles,
  createSubsectionObject,
} from '@common/helpers/op.helper';
import { IBudgetTree } from '@modules/operation-plan/interfaces/budget-tree.interface';
import {
  assignSectionIdentity,
  assignSectionUids,
} from '@modules/operation-plan/utils/section-uids.util';
import {
  resolveTitleFormat,
  TitleResolutionContext,
} from '@modules/operation-plan/utils/resolve-title-format.util';
import { materializeTemplateBudget } from '@modules/operation-plan/utils/template-budget-to-op-budget.util';
import {
  buildWorkProgrammesSection,
  WorkProgrammeInput,
  WorkProgrammeRow,
} from '@modules/operation-plan/utils/work-programmes-section.util';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TemplateItem } from '@modules/op-plan-template/types/template-item.type';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';

/** A template section as consumed by materialization (typed view of the stored loose object). */
export interface MaterializationTemplateSection {
  uid: string;
  order: number;
  titleFormat?: TitleFormat | null;
  visibleForSubsidiary?: boolean;
  items?: TemplateItem[];
}

/** The published template fields materialization reads. */
export interface MaterializationTemplate {
  opPlanTitleFormat?: TitleFormat | null;
  sections?: MaterializationTemplateSection[];
}

/** The organizational entity the OP is created for. */
export interface MaterializationEntity {
  id: number;
  fullName: string;
  shortName: string;
}

interface SectionContentEntry {
  type: ESectionContentType;
  value: object;
  required?: boolean;
}

/** A single OP section produced from a template section. */
export interface MaterializedSection {
  title: string;
  order: number;
  templateSectionUid: string;
  content?: SectionContentEntry[];
  entities?: unknown[];
  manpower?: unknown[];
  budgetData?: IBudgetTree;
  keyProcessesTable?: Table;
  table?: Table;
  workPrograms?: WorkProgrammeRow[];
  requiredParts?: ETemplateItemType[];
}

export interface MaterializedPlan {
  title: string;
  sections: Record<string, MaterializedSection>;
}

const byOrder = <T extends { order: number }>(a: T, b: T): number =>
  a.order - b.order;

/**
 * Named-field element types whose `required` flag has no per-item slot on the
 * plan `Section` (they become `entities`/`budgetData`/`keyProcessesTable`/… ),
 * so a section-level `requiredParts` list carries their requirement instead.
 * Content items (Subsection/Text Area) carry their own `content[].required`.
 */
const NAMED_REQUIRED_ELEMENT_TYPES = new Set<ETemplateItemType>([
  ETemplateItemType.OP_PLAN_ELEMENTS,
  ETemplateItemType.BUDGET,
  ETemplateItemType.KEY_PROCESSES,
  ETemplateItemType.MANPOWER_TABLE,
  ETemplateItemType.WORK_PROGRAMMES,
  ETemplateItemType.TABLE,
  ETemplateItemType.RISKS_MITIGANTS_TABLE,
]);

/**
 * Builds a plan-side table from a template element's columns: each column's
 * `label` becomes the header and its `uid` the `accessorKey` (the documented
 * accessor seed), seeded with one empty row keyed by those accessors.
 */
const buildTableFromColumns = (
  columns: { uid: string; label: string }[],
): Table => ({
  columns: columns.map((column) => ({
    header: column.label,
    accessorKey: column.uid,
  })),
  data: [
    Object.fromEntries(
      columns.map((column) => [column.uid, createEmptyRichText()]),
    ),
  ],
});

/**
 * Materializes a published template into the `{ title, sections }` shape an OP
 * document is created with. Template sections become OP sections keyed by the
 * template section uid (opaque map key), each stamped with its `order` and
 * `templateSectionUid`; each template item is instantiated into the matching OP
 * `Section` field. For a Subsidiary OP, only `visibleForSubsidiary` sections and
 * items are materialized (the AOP-6736 flags). Section/child uids are stamped by
 * the shared identity pass, mirroring the legacy prefill.
 *
 * `entityTypeLabel` is the `ENTITY_TYPE`-token display string, precomputed by the
 * caller (e.g. "Unit" for a management-unit department, which the coarse
 * `entityType` enum can't express); `entityType` itself drives the subsidiary
 * visibility filter.
 */
export const materializeTemplate = (
  template: MaterializationTemplate,
  entity: MaterializationEntity,
  year: number,
  entityType: EOperationPlanEntityType,
  entityTypeLabel: string,
  workProgrammes: WorkProgrammeInput[],
): MaterializedPlan => {
  const ctx: TitleResolutionContext = {
    year,
    fullName: entity.fullName,
    shortName: entity.shortName,
    entityTypeLabel,
  };
  const isSubsidiary = entityType === EOperationPlanEntityType.SUBSIDIARY;

  const sections: Record<string, MaterializedSection> = {};

  const templateSections = [...(template.sections ?? [])].sort(byOrder);
  for (const templateSection of templateSections) {
    if (isSubsidiary && !templateSection.visibleForSubsidiary) {
      continue;
    }

    const items = [...(templateSection.items ?? [])]
      .filter((item) => !isSubsidiary || item.visibleForSubsidiary)
      .sort(byOrder);

    const section: MaterializedSection = {
      title: resolveTitleFormat(templateSection.titleFormat, ctx),
      order: templateSection.order,
      templateSectionUid: templateSection.uid,
    };
    const content: SectionContentEntry[] = [];

    for (const item of items) {
      switch (item.type) {
        case ETemplateItemType.OP_PLAN_ELEMENTS:
          section.entities = [];
          break;
        case ETemplateItemType.BUDGET:
          section.budgetData = materializeTemplateBudget(
            item.categories,
            entity.id,
          );
          break;
        case ETemplateItemType.KEY_PROCESSES:
          section.keyProcessesTable = buildTableFromColumns(item.columns);
          break;
        case ETemplateItemType.MANPOWER_TABLE:
          section.manpower = [];
          break;
        case ETemplateItemType.WORK_PROGRAMMES:
          section.workPrograms = buildWorkProgrammesSection(workProgrammes);
          break;
        case ETemplateItemType.SUBSECTION:
          // The subsection heading comes from `predefinedText`, not `label`:
          // only `predefinedText` (a TitleFormat) can carry the ORG_SHORT_NAME
          // token needed to reproduce the dynamic legacy headings (e.g.
          // "TRME Mission"); `label` is the static builder-side name.
          content.push({
            type: ESectionContentType.SUBSECTION,
            value: createSubsectionObject({
              ...createIncludedChildrenStyles(),
              text: resolveTitleFormat(item.predefinedText, ctx),
            }),
            required: item.required,
          });
          break;
        case ETemplateItemType.TEXT_AREA:
          content.push({
            type: ESectionContentType.DESCRIPTION,
            // Empty predefinedText (the retrofit case) resolves to '' → an empty
            // description, byte-identical to the legacy DESCRIPTION blocks.
            value: createDescriptionObject(
              resolveTitleFormat(item.predefinedText, ctx) || undefined,
            ),
            required: item.required,
          });
          break;
        case ETemplateItemType.TABLE:
        case ETemplateItemType.RISKS_MITIGANTS_TABLE:
          section.table = buildTableFromColumns(item.columns);
          break;
        case ETemplateItemType.ADD_FIELD:
          // A positional button marker (AOP-6768): it holds the "+ Add Field"
          // button's slot in the ordered content[], so user-added
          // Subsection/Description entries land directly above it in the OP
          // builder. Carries no real payload, but `Content.value` is a required
          // Mixed field and an empty `{}` does not survive the copy-save
          // round-trip (Mongoose `.set()` treats it as absent → required
          // fails), so a stable non-empty marker value is used. A `uid` is
          // stamped by the assignSectionUids pass.
          content.push({
            type: ESectionContentType.ADD_FIELD,
            value: { addField: true },
          });
          break;
        default:
          // Tolerant reader: an unrecognised (future-catalog) item type is
          // skipped rather than throwing, matching the template module's
          // filter-unknown-on-read convention.
          break;
      }
    }

    if (content.length > 0) {
      section.content = content;
    }

    // Named-field elements have no per-item slot for `required`; record the
    // required ones on the section so the validation engine (AOP-6708) can
    // enforce them. `'required' in item` narrows away variants (e.g. Add Field)
    // that carry no flag.
    const requiredParts = items
      .filter(
        (item) =>
          NAMED_REQUIRED_ELEMENT_TYPES.has(item.type) &&
          'required' in item &&
          item.required,
      )
      .map((item) => item.type);
    if (requiredParts.length > 0) {
      section.requiredParts = requiredParts;
    }

    sections[templateSection.uid] = section;
  }

  assignSectionUids(sections);
  assignSectionIdentity(sections);

  return {
    title: resolveTitleFormat(template.opPlanTitleFormat, ctx),
    sections,
  };
};
