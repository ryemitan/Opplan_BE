import { ManpowerTable } from '@common/database/schemas/manpower-table.schema';
import { SectionTable, Table } from '@common/database/schemas/table.schema';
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
import { FIRST_TEMPLATE_YEAR } from '@modules/op-plan-template/op-plan-template.constants';
import {
  TemplateItem,
  WorkProgrammePillar,
} from '@modules/op-plan-template/types/template-item.type';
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
  /**
   * The planning year the template is published for; `null`/absent on an
   * Unpublished one. Only used to tell the migration-seeded legacy-year
   * templates apart from real (2027+) ones when dispatching Work Programmes —
   * every other year-dependent value comes from the `year` argument, which the
   * preview flow substitutes for a yearless template.
   */
  year?: number | null;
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
  label?: string;
}

/** A single OP section produced from a template section. */
export interface MaterializedSection {
  title: string;
  order: number;
  templateSectionUid: string;
  // The Work Programmes element label renders as the heading above the WP
  // tables in the OP builder (AC 2.1/2.2). Set from the WP element `label` at
  // materialization — mirrors the legacy hardcoded `subtitle` — and omitted
  // when the admin removed the label.
  subtitle?: string;
  content?: SectionContentEntry[];
  entities?: unknown[];
  manpower?: unknown[];
  // The Manpower element's label and columns (AOP-6968); its rows go to
  // `manpower`, which the plan user fills in.
  manpowerTable?: ManpowerTable;
  budgetData?: IBudgetTree;
  keyProcessesTable?: Table;
  table?: Table;
  tables?: SectionTable[];
  workPrograms?: (WorkProgrammeRow | ConfigurableWorkProgrammePillar)[];
  // Set only on the configurable (2027+) branch, so readers can tell a
  // template-driven Work Programmes element from the legacy one even when the
  // filtered pillar list comes out empty (AOP-6977).
  workProgramsConfigurable?: boolean;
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
 *
 * Work Programmes is deliberately absent (AOP-6978): it has no element-level
 * mandatory/optional setting. Requiredness is configured per pillar/objective
 * (`workPrograms[].tables[].required`) against the entities assigned to that
 * pillar, so an entity assigned to none gets an empty — and legitimately
 * unfillable — Work Programmes element.
 */
const NAMED_REQUIRED_ELEMENT_TYPES = new Set<ETemplateItemType>([
  ETemplateItemType.OP_PLAN_ELEMENTS,
  ETemplateItemType.BUDGET,
  ETemplateItemType.KEY_PROCESSES,
  ETemplateItemType.MANPOWER_TABLE,
  ETemplateItemType.TABLE,
  ETemplateItemType.RISKS_MITIGANTS_TABLE,
]);

/**
 * Builds a plan-side table from a template element's columns: each column's
 * `label` becomes the header and its `uid` the `accessorKey` (the documented
 * accessor seed), seeded with one empty row keyed by those accessors. An
 * optional column `tooltip` is carried through when present (Work Programmes
 * columns, AOP-6181) and omitted otherwise.
 */
export const buildTableFromColumns = (
  columns: { uid: string; label: string; tooltip?: string }[],
): Table => ({
  columns: columns.map((column) => ({
    header: column.label,
    accessorKey: column.uid,
    ...(column.tooltip ? { tooltip: column.tooltip } : {}),
  })),
  data: [
    Object.fromEntries(
      columns.map((column) => [column.uid, createEmptyRichText()]),
    ),
  ],
});

/** A configurable Work Programmes pillar materialized onto an OP document. */
export interface ConfigurableWorkProgrammePillar {
  uid: string;
  name: string;
  tables: Array<{
    uid?: string;
    label: string;
    required: boolean;
    columns: Table['columns'];
    data: Table['data'];
  }>;
}

/**
 * Builds the configurable (2027+) Work Programmes pillars for one OP entity
 * (AOP-6181): keeps only pillars the entity is assigned to, in template order;
 * each table's label resolves the `ASSIGNED_ENTITY_SHORT_NAMES` token against
 * this pillar's joined short names, carries its `required` flag, and seeds one
 * empty row from the columns. Empty pillar list ⇒ caller uses the legacy path.
 */
const buildConfigurableWorkProgrammes = (
  pillars: WorkProgrammePillar[],
  entityId: number,
  entityType: EOperationPlanEntityType,
  assignedShortNamesByPillarUid: Map<string, string>,
  ctx: TitleResolutionContext,
): ConfigurableWorkProgrammePillar[] =>
  [...pillars]
    .sort(byOrder)
    .filter((pillar) =>
      (pillar.assignedEntities ?? []).some(
        (assigned) =>
          assigned.id === entityId && assigned.entityType === entityType,
      ),
    )
    .map((pillar) => ({
      uid: pillar.uid,
      name: pillar.name ?? '',
      tables: [...(pillar.tables ?? [])].sort(byOrder).map((table) => {
        const built = buildTableFromColumns(table.columns);
        return {
          uid: table.uid,
          label: resolveTitleFormat(table.label, {
            ...ctx,
            assignedEntityShortNames:
              assignedShortNamesByPillarUid.get(pillar.uid) ?? '',
          }),
          required: table.required,
          columns: built.columns,
          data: built.data,
        };
      }),
    }));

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
  // Per-pillar comma-joined assigned-entity short names, keyed by pillar uid
  // (AOP-6181). Pre-resolved by the caller (needs DB reads); empty for the
  // legacy hardcoded path, so it defaults to an empty map.
  assignedShortNamesByPillarUid: Map<string, string> = new Map(),
): MaterializedPlan => {
  const ctx: TitleResolutionContext = {
    year,
    fullName: entity.fullName,
    shortName: entity.shortName,
    entityTypeLabel,
  };
  const isSubsidiary = entityType === EOperationPlanEntityType.SUBSIDIARY;
  const isLegacyYearTemplate =
    template.year != null && template.year < FIRST_TEMPLATE_YEAR;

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
    const tables: SectionTable[] = [];

    for (const item of items) {
      switch (item.type) {
        case ETemplateItemType.OP_PLAN_ELEMENTS:
          section.entities = [];
          break;
        case ETemplateItemType.BUDGET:
          section.budgetData = {
            ...materializeTemplateBudget(item.categories, {
              id: entity.id,
              type: entityType,
            }),
            // AOP-6968: the element label is the heading the OP builder renders
            // above the element. Every named element below carries it the same
            // way — omitted, not defaulted, when the admin left it blank, so a
            // cleared label renders no heading instead of a generic one.
            ...(item.label ? { label: item.label } : {}),
          };
          break;
        case ETemplateItemType.KEY_PROCESSES:
          section.keyProcessesTable = {
            ...buildTableFromColumns(item.columns),
            ...(item.label ? { label: item.label } : {}),
          };
          break;
        case ETemplateItemType.MANPOWER_TABLE:
          section.manpower = [];
          // The label and columns the template defines, kept apart from the
          // rows above: `manpower` is what the plan user fills in, this is what
          // the admin configured. Column labels stay raw — their dynamic tokens
          // ({Organization Entity Short Name}, Total {OP Year}) are resolved for
          // display by the FE, as they are everywhere else.
          section.manpowerTable = {
            ...(item.label ? { label: item.label } : {}),
            columns: item.columns.map((column) => ({
              uid: column.uid,
              label: column.label,
              mandatory: column.mandatory,
            })),
          };
          break;
        case ETemplateItemType.WORK_PROGRAMMES: {
          // AC 2.1/2.2: the element label is the heading shown above the Work
          // Programme tables in the OP builder. Materialize it onto the section
          // `subtitle` (the field the legacy hardcoded path used); a removed or
          // empty label omits the heading entirely. Applies to both the
          // configurable and legacy-fallback branches below.
          if (item.label) {
            section.subtitle = item.label;
          }
          // Dispatch by the template's own year, then by payload presence
          // (AOP-6181): a real (2027+) or still-Unpublished template carries
          // pillars → build them filtered by assignment. The migration-seeded
          // legacy-year templates fall back to the byte-identical hardcoded
          // 12-pillar section — they do carry pillars (AOP-7079, so the builder
          // renders the section instead of an empty state), but those pillars are
          // unassigned by design and the 2024–2026 OP document must stay
          // identical to the pre-template era. Keyed on `template.year`, not the
          // `year` argument, which the preview flow fills in from the calendar
          // year for a yearless template.
          const pillars = item.pillars ?? [];
          if (isLegacyYearTemplate || pillars.length === 0) {
            section.workPrograms = buildWorkProgrammesSection(workProgrammes);
          } else {
            section.workPrograms = buildConfigurableWorkProgrammes(
              pillars,
              entity.id,
              entityType,
              assignedShortNamesByPillarUid,
              ctx,
            );
            // Marks the branch, not its result (AOP-6977): an entity assigned
            // to no pillar materializes an empty list, which is otherwise
            // indistinguishable from the legacy shape and would be rendered —
            // and saved back — as the legacy 12 programmes.
            section.workProgramsConfigurable = true;
          }
          break;
        }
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
            // Unlike a Subsection, a Text Area's heading is its element label
            // rather than its own value (AOP-6968); omitted when left blank.
            ...(item.label ? { label: item.label } : {}),
          });
          break;
        case ETemplateItemType.TABLE:
        case ETemplateItemType.RISKS_MITIGANTS_TABLE: {
          // A section may hold several Table elements, so each one is
          // materialized into `tables[]` (AOP-6971) — the single `table` field
          // below can only hold one and used to be overwritten by whichever
          // table came last, silently dropping the rest.
          //
          // The uid is seeded from the template element rather than left to the
          // uid pass (the Work Programmes pillar tables seed theirs the same
          // way), so a table keeps one identity across the plan's lifetime.
          const built: Table = {
            uid: item.uid,
            ...buildTableFromColumns(item.columns),
          };
          tables.push({
            ...built,
            // Draft-optional on a single-table section — omitted, not defaulted,
            // when the admin left it blank.
            ...(item.label ? { label: item.label } : {}),
            required: item.required,
            kind:
              item.type === ETemplateItemType.RISKS_MITIGANTS_TABLE
                ? 'risksMitigants'
                : 'table',
          });
          break;
        }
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

    if (tables.length > 0) {
      section.tables = tables;
    }

    // Named-field elements have no per-item slot for `required`; record the
    // required ones on the section so the validation engine (AOP-6708) can
    // enforce them. `'required' in item` narrows away variants (e.g. Add Field)
    // that carry no flag.
    // Deduped: a section may hold several required Table elements, and this
    // list is a set of *types*. Per-table requirements are carried faithfully
    // by `tables[].required` — this stays a coarse "the section has a required
    // table" marker for readers that predate `tables[]`.
    const requiredParts = [
      ...new Set(
        items
          .filter(
            (item) =>
              NAMED_REQUIRED_ELEMENT_TYPES.has(item.type) &&
              'required' in item &&
              item.required,
          )
          .map((item) => item.type),
      ),
    ];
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
