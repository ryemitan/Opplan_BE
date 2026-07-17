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
 * The Work Programmes content element. At most one may exist across the whole
 * template (singleton, enforced at the service layer). Always mandatory
 * (`required: true` — cannot be optional). `label` is an optional element
 * label. Carries no payload: the work programme tables (12 programmes, their
 * strategic / new-products / funding-strategies tables and the
 * pillars/objectives they key off) are fixed in code and are not configurable
 * in the template — the element only records where the work programmes block
 * is placed. Structural changes are tracked in AOP-6181.
 */
export type WorkProgrammesItem = {
  uid: string;
  type: ETemplateItemType.WORK_PROGRAMMES;
  order: number;
  label?: string;
  required: true;
  // Subsidiaries always have access to Work Programmes — pinned true and
  // silently forced at save time (AOP-6736), mirroring the `required` pin.
  visibleForSubsidiary: true;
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
