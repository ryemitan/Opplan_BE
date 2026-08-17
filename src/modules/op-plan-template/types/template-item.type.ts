import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import { TemplateBudgetCategory } from '@modules/op-plan-template/types/template-budget.type';

/**
 * A Subsection Name content element configured on a template section.
 * `label` is the admin-entered subsection name (optional: may be omitted or
 * empty while the template is a draft; publish-time validation enforces
 * completeness). `predefinedText` reuses the title-format value object
 * (ordered plain-text and/or variable-token segments) and may be empty.
 * `order` is 1-based and contiguous within the owning section's `items[]`.
 */
export type SubsectionItem = {
  uid: string;
  type: ETemplateItemType.SUBSECTION;
  order: number;
  label?: string;
  required: boolean;
  visibleForSubsidiary: boolean;
  predefinedText: TitleFormat;
};

/**
 * A Text Area content element configured on a template section. Instantiates
 * into the plan-side `description` rich-text content. `label` is required and
 * non-empty (enforced at save time, unlike the draft-empty Subsection label).
 * `predefinedText` reuses the title-format value object but holds plain-text
 * segments only — no variable tokens; an empty array = none.
 */
export type TextAreaItem = {
  uid: string;
  type: ETemplateItemType.TEXT_AREA;
  order: number;
  label: string;
  required: boolean;
  visibleForSubsidiary: boolean;
  predefinedText: TitleFormat;
};

/**
 * A single admin-defined column of a Table content element. Array position is
 * the column order — no explicit `order` field. `uid` is the stable identity
 * used for rename/reorder on the FE and as the `accessorKey` seed when the
 * element instantiates into a plan-side table.
 */
export type TableColumn = {
  uid: string;
  label: string;
};

/**
 * A customizable Table content element configured on a template section.
 * `label` is draft-optional while the section holds a single table; with two
 * or more tables in one section every label must be non-empty (validated at
 * save time). `columns` holds 1..11 entries in display order.
 */
export type TableItem = {
  uid: string;
  type: ETemplateItemType.TABLE;
  order: number;
  label?: string;
  required: boolean;
  visibleForSubsidiary: boolean;
  columns: TableColumn[];
};

/**
 * The Budget content element. At most one may exist across the whole template.
 * Always mandatory (`required: true` — cannot be optional). `label` is an
 * optional element label. `categories` are dynamic (Revenue/Expenditure, many
 * of each, add/rename/reorder/delete) plus exactly one fixed Capital
 * Expenditure category — see {@link TemplateBudgetCategory}. The builder's
 * "Total Expenses" and "Net Income/Loss" are FE-derived, never stored.
 */
export type BudgetItem = {
  uid: string;
  type: ETemplateItemType.BUDGET;
  order: number;
  label?: string;
  required: true;
  // Incompatible with Subsidiary OP Plans — always false (AOP-6736).
  visibleForSubsidiary: false;
  categories: TemplateBudgetCategory[];
};

/**
 * A single column of a Key Processes Table content element. Array position is
 * the column order — no explicit `order` field. `uid` is the stable identity
 * used for rename/reorder. `mandatory` marks a column the builder locks against
 * rename/delete (the predefined Key Processes / Deliverables / Primary Customers
 * columns); Outcomes and admin-added columns are non-mandatory. The flag is
 * stored/returned faithfully — the locking itself is FE-driven.
 */
export type KeyProcessesTableColumn = {
  uid: string;
  label: string;
  mandatory: boolean;
};

/**
 * The Key Processes Table content element. At most one may exist across the
 * whole template (singleton, enforced at the service layer). Always mandatory
 * (`required: true` — cannot be optional). `label` is an optional element label.
 * `columns` holds 1..11 entries in display order, seeded with the predefined
 * columns and extended with admin-added ones.
 */
export type KeyProcessesTableItem = {
  uid: string;
  type: ETemplateItemType.KEY_PROCESSES;
  order: number;
  label?: string;
  required: true;
  visibleForSubsidiary: boolean;
  columns: KeyProcessesTableColumn[];
};

/**
 * The OP Plan Elements content element. At most one may exist across the whole
 * template (singleton, enforced at the service layer). Always mandatory
 * (`required: true` — cannot be optional). `label` is an optional element
 * label. Carries no payload: the initiative → programme → project → key
 * activity → activity hierarchy and its validation rules are fixed in code and
 * are not configurable in the template — the element only records where the
 * hierarchy is placed.
 */
export type OpPlanElementsItem = {
  uid: string;
  type: ETemplateItemType.OP_PLAN_ELEMENTS;
  order: number;
  label?: string;
  required: true;
  // Incompatible with Subsidiary OP Plans — always false (AOP-6736).
  visibleForSubsidiary: false;
};

/**
 * A single Manpower Table column. `mandatory` marks the predefined columns that
 * the builder locks against rename/reorder/delete (the org-entity, current/
 * required-staff and total columns); admin-added columns are non-mandatory. The
 * flag is stored/returned faithfully — the locking itself is FE-driven. `label`
 * is a plain string: the predefined dynamic/year-token headers (e.g.
 * `{Organization Entity Short Name}`, `Total {OP Year}`) are stored as plain
 * labels and resolved for display by the FE.
 */
export type ManpowerTableColumn = {
  uid: string;
  label: string;
  mandatory: boolean;
};

/**
 * The Manpower Table content element. At most one may exist across the whole
 * template (singleton, enforced at the service layer). Always mandatory
 * (`required: true` — cannot be optional). `label` is an optional element label.
 * `columns` holds 1..11 entries in display order, seeded with the predefined
 * columns and extended with admin-added ones.
 */
export type ManpowerTableItem = {
  uid: string;
  type: ETemplateItemType.MANPOWER_TABLE;
  order: number;
  label?: string;
  required: true;
  // Incompatible with Subsidiary OP Plans — always false (AOP-6736).
  visibleForSubsidiary: false;
  columns: ManpowerTableColumn[];
};

/**
 * A single Risks and Mitigants Table column. `mandatory` marks the two
 * predefined columns the builder locks against rename/reorder/delete ("Risks",
 * "Mitigants"); admin-added columns are non-mandatory. The flag is
 * stored/returned faithfully — the locking itself is FE-driven. `label` is a
 * plain string.
 */
export type RisksMitigantsTableColumn = {
  uid: string;
  label: string;
  mandatory: boolean;
};

/**
 * The Risks and Mitigants Table content element. At most one may exist across
 * the whole template (singleton, enforced at the service layer). Unlike the
 * Budget/Key Processes/Manpower elements, `required` is admin-configurable
 * (default optional, FE-seeded) — not pinned true. `label` is an optional
 * element label. `columns` holds 2..11 entries in display order, seeded with
 * the two predefined mandatory columns and extended with admin-added ones.
 */
export type RisksMitigantsTableItem = {
  uid: string;
  type: ETemplateItemType.RISKS_MITIGANTS_TABLE;
  order: number;
  label?: string;
  required: boolean;
  visibleForSubsidiary: boolean;
  columns: RisksMitigantsTableColumn[];
};

/**
 * A single admin-defined column of a Work Programmes pillar table. Array
 * position is the column order — no explicit `order` field, mirroring
 * {@link TableColumn}. `uid` is the stable identity (rename/reorder + the
 * `accessorKey` seed on materialization); `label` is the plain-text header;
 * `tooltip` is optional help text shown via the column's info icon (AC 4.3.2).
 */
export type WorkProgrammePillarColumn = {
  uid: string;
  label: string;
  tooltip?: string;
};

/**
 * A single table within a Work Programmes pillar/objective. `label` is a
 * {@link TitleFormat} (ordered text/token segments) so it can embed the
 * `ASSIGNED_ENTITY_SHORT_NAMES` variable; it is draft-optional (publish-time
 * validation enforces completeness). `required` marks a table users must fill
 * (≥1 row) before submitting the OP Plan (default false). `columns` holds 1..11
 * entries in display order.
 */
export type WorkProgrammePillarTable = {
  uid: string;
  order: number;
  label?: TitleFormat;
  required: boolean;
  columns: WorkProgrammePillarColumn[];
};

/**
 * An organizational entity assigned to a pillar/objective. Stored as a typed
 * pair — org-entity ids are not globally unique across the Division/Department/
 * Subsidiary tables, so the `entityType` disambiguates. Assignment is at the
 * pillar level only (AC 5.4); the set is frozen when the template is published.
 */
export type WorkProgrammeAssignedEntity = {
  id: number;
  entityType: EOperationPlanEntityType;
};

/**
 * A configurable pillar/objective inside the Work Programmes element. `name` is
 * plain text, draft-optional (publish-time enforces non-empty). `order` is
 * 1-based and contiguous within the element's `pillars[]` (drives builder
 * display order, AC 7). `tables` holds one or more tables (AC 3.2/4.2).
 * `assignedEntities` lists the org entities that contribute to this pillar
 * (default none, AC 5.3) — the 2027+ replacement for the legacy Edit-panel
 * junction assignment.
 */
export type WorkProgrammePillar = {
  uid: string;
  order: number;
  name?: string;
  tables: WorkProgrammePillarTable[];
  assignedEntities: WorkProgrammeAssignedEntity[];
};

/**
 * The Work Programmes content element. At most one may exist across the whole
 * template (singleton, enforced at the service layer). It has no element-level
 * mandatory/optional setting (AOP-6978) — a stored `required` is legacy data
 * and is ignored. `label` is an optional element
 * label (defaults to the TIER-1 heading). `pillars` is the configurable
 * structure introduced by AOP-6181: an ordered list of pillars/objectives, each
 * with its tables/columns and its assigned org entities. It is optional — an
 * absent or empty `pillars` means the legacy hardcoded work-programmes block is
 * materialized instead (dispatch-by-presence); published 2027+ templates always
 * carry at least one pillar (publish-time validated).
 */
export type WorkProgrammesItem = {
  uid: string;
  type: ETemplateItemType.WORK_PROGRAMMES;
  order: number;
  label?: string;
  /** Legacy, ignored (AOP-6978) — kept so stored templates still type-check. */
  required?: boolean;
  // Subsidiaries always have access to Work Programmes — pinned true and
  // silently forced at save time (AOP-6736).
  visibleForSubsidiary: true;
  pillars?: WorkProgrammePillar[];
};

/**
 * The "+ Add Field" content element (AOP-6768). Carries no configuration: it is
 * a positional marker that renders in the OP builder as a button letting users
 * add Subsection/Description elements above it. Cannot be marked
 * mandatory/optional (no `required`) and has no `label` — the leanest member of
 * the union. At most one may exist per section (enforced at the service layer).
 */
export type AddFieldItem = {
  uid: string;
  type: ETemplateItemType.ADD_FIELD;
  order: number;
  visibleForSubsidiary: boolean;
};

/**
 * Discriminated union of template content elements, keyed by `type`. Future
 * element tickets (free fields) extend this union with their own members.
 */
export type TemplateItem =
  | SubsectionItem
  | TextAreaItem
  | TableItem
  | BudgetItem
  | KeyProcessesTableItem
  | OpPlanElementsItem
  | ManpowerTableItem
  | RisksMitigantsTableItem
  | WorkProgrammesItem
  | AddFieldItem;
