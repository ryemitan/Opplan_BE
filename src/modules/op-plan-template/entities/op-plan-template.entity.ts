import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import { TitleFormat } from '@modules/op-plan-template/types/title-format.type';
import { TemplateBudgetCategory } from '@modules/op-plan-template/types/template-budget.type';
import {
  TITLE_FORMAT_ITEMS_SCHEMA,
  TitleSegmentTextDto,
  TitleSegmentTokenDto,
} from '@modules/op-plan-template/dto/title-format.dto';

export class OpPlanTemplateUserEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class OpPlanTemplateEntity {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: EOpPlanTemplateStatus })
  status: EOpPlanTemplateStatus;

  @ApiProperty({ nullable: true })
  year: number | null;

  @ApiProperty({
    description:
      'True for migration-seeded default templates (Standard + legacy year ' +
      'templates). Such year-templates cannot be unpublished while OP plans ' +
      'exist for their year.',
  })
  isDefault: boolean;

  @ApiProperty({ nullable: true })
  updatedAt: Date | null;

  @ApiProperty({ nullable: true, type: OpPlanTemplateUserEntity })
  changedByUser: OpPlanTemplateUserEntity | null;

  @ApiProperty({ nullable: true })
  createdAt: Date | null;

  @ApiProperty({ nullable: true, type: OpPlanTemplateUserEntity })
  createdByUser: OpPlanTemplateUserEntity | null;

  @ApiProperty({ nullable: true, type: OpPlanTemplateUserEntity })
  editingUser: OpPlanTemplateUserEntity | null;

  @ApiProperty({
    nullable: true,
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
  })
  opPlanTitleFormat: TitleFormat | null;

  @ApiProperty({
    description:
      'True when ≥1 OP Plan has been created from this template — the ' +
      'template is then frozen and cannot be unpublished (AOP-6678).',
  })
  hasCreatedOpPlans: boolean;
}

/**
 * Identity + position fields shared by every template item entity. Each item
 * type extends this and adds its own `type` discriminator plus its
 * element-specific fields (label/required/visibleForSubsidiary vary per element,
 * so they stay on the concrete classes as documentation).
 */
export class BaseTemplateItemEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({ description: 'Stored position within the section (1-based).' })
  order: number;
}

/** `uid` + `label` shared by every template column entity. */
export class TemplateColumnEntity {
  @ApiProperty({ description: 'Stable column identity.' })
  uid: string;

  @ApiProperty({ description: 'Column header. Plain text, non-empty.' })
  label: string;
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class SubsectionItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.SUBSECTION] })
  type: ETemplateItemType.SUBSECTION;

  @ApiProperty({
    description:
      'Admin-entered subsection name. May be empty while the template is a ' +
      'draft.',
  })
  label: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  required: boolean;

  @ApiProperty({
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false. Does not affect Division/Department OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'Predefined text as ordered plain-text and/or variable-token segments. ' +
      'May be empty.',
  })
  predefinedText: TitleFormat;

  @ApiProperty({
    description:
      'Render-time serial number counted among Subsection Name elements only ' +
      '(1-based) — other element types do not consume a number. Not stored; ' +
      'updates automatically when items are reordered.',
  })
  serialNumber: number;
}

@ApiExtraModels(TitleSegmentTextDto)
export class TextAreaItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.TEXT_AREA] })
  type: ETemplateItemType.TEXT_AREA;

  @ApiProperty({
    description: 'Admin-entered field label. Non-empty at save time.',
  })
  label: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  required: boolean;

  @ApiProperty({
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false. Does not affect Division/Department OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: 'array',
    items: { $ref: getSchemaPath(TitleSegmentTextDto) },
    description:
      'Predefined text as ordered plain-text segments (no variable tokens). ' +
      'May be empty.',
  })
  predefinedText: TitleFormat;
}

export class TableColumnEntity extends TemplateColumnEntity {}

export class TableItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.TABLE] })
  type: ETemplateItemType.TABLE;

  @ApiProperty({
    description:
      'Admin-entered table label. May be empty while the section holds a ' +
      'single table; non-empty on every table when a section holds two or ' +
      'more.',
  })
  label: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  required: boolean;

  @ApiProperty({
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false. Does not affect Division/Department OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: [TableColumnEntity],
    description:
      'Admin-defined columns in display order (array position = column ' +
      'order). Between 1 and 11 entries.',
  })
  columns: TableColumnEntity[];
}

export class BudgetItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.BUDGET] })
  type: ETemplateItemType.BUDGET;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description: 'Always true — the Budget element is mandatory.',
  })
  required: boolean;

  @ApiProperty({
    enum: [false],
    description:
      'Always false — the Budget element is incompatible with Subsidiary ' +
      'OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: [Object],
    description:
      'Dynamic categories (Revenue/Expenditure, many of each) plus the fixed ' +
      'Capital Expenditure category, each with their groups/sub-groups/fields.',
  })
  categories: TemplateBudgetCategory[];
}

export class KeyProcessesTableColumnEntity extends TemplateColumnEntity {
  @ApiProperty({
    description:
      'Whether the column is locked against rename/delete in the builder.',
  })
  mandatory: boolean;
}

export class KeyProcessesTableItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.KEY_PROCESSES] })
  type: ETemplateItemType.KEY_PROCESSES;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description: 'Always true — the Key Processes Table is mandatory.',
  })
  required: boolean;

  @ApiProperty({
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false. Does not affect Division/Department OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: [KeyProcessesTableColumnEntity],
    description:
      'Columns in display order (array position = column order). Between 1 ' +
      'and 11 entries.',
  })
  columns: KeyProcessesTableColumnEntity[];
}

export class OpPlanElementsItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.OP_PLAN_ELEMENTS] })
  type: ETemplateItemType.OP_PLAN_ELEMENTS;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description: 'Always true — the OP Plan Elements element is mandatory.',
  })
  required: boolean;

  @ApiProperty({
    enum: [false],
    description:
      'Always false — OP Plan Elements are incompatible with Subsidiary ' +
      'OP Plans.',
  })
  visibleForSubsidiary: boolean;
}

export class ManpowerTableColumnEntity extends TemplateColumnEntity {
  @ApiProperty({
    description:
      'Whether the column is locked against rename/reorder/delete in the ' +
      'builder.',
  })
  mandatory: boolean;
}

export class ManpowerTableItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.MANPOWER_TABLE] })
  type: ETemplateItemType.MANPOWER_TABLE;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description: 'Always true — the Manpower Table is mandatory.',
  })
  required: boolean;

  @ApiProperty({
    enum: [false],
    description:
      'Always false — the Manpower Table is incompatible with Subsidiary ' +
      'OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: [ManpowerTableColumnEntity],
    description:
      'Columns in display order (array position = column order). Between 1 ' +
      'and 11 entries.',
  })
  columns: ManpowerTableColumnEntity[];
}

export class RisksMitigantsTableColumnEntity extends TemplateColumnEntity {
  @ApiProperty({
    description:
      'Whether the column is locked against rename/reorder/delete in the ' +
      'builder (the predefined Risks / Mitigants columns).',
  })
  mandatory: boolean;
}

export class RisksMitigantsTableItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.RISKS_MITIGANTS_TABLE] })
  type: ETemplateItemType.RISKS_MITIGANTS_TABLE;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description:
      'Admin-configurable — whether the element must be filled before ' +
      'submitting the OP Plan (defaults to optional on the FE).',
  })
  required: boolean;

  @ApiProperty({
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false. Does not affect Division/Department OP Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: [RisksMitigantsTableColumnEntity],
    description:
      'Columns in display order (array position = column order). Between 2 ' +
      'and 11 entries.',
  })
  columns: RisksMitigantsTableColumnEntity[];
}

export class WorkProgrammePillarColumnEntity extends TemplateColumnEntity {
  @ApiProperty({
    required: false,
    description: 'Optional column tooltip shown via the info icon (AOP-6181).',
  })
  tooltip?: string;
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class WorkProgrammePillarTableEntity {
  @ApiProperty({ required: false })
  uid?: string;

  @ApiProperty({ description: 'Position within the pillar (1-based).' })
  order: number;

  @ApiProperty({
    required: false,
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'Table label as text/token segments; may embed the assigned-entities ' +
      'variable. Absent while the pillar is a draft.',
  })
  label?: TitleFormat;

  @ApiProperty({
    description:
      'Whether users must fill at least one row before submitting the OP Plan.',
  })
  required: boolean;

  @ApiProperty({ type: [WorkProgrammePillarColumnEntity] })
  columns: WorkProgrammePillarColumnEntity[];
}

export class WorkProgrammeAssignedEntityEntity {
  @ApiProperty({
    description: 'Organizational entity id (scoped by entityType).',
  })
  id: number;

  @ApiProperty({ enum: EOperationPlanEntityType })
  entityType: EOperationPlanEntityType;
}

export class WorkProgrammePillarEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({ description: 'Position within the element (1-based).' })
  order: number;

  @ApiProperty({
    required: false,
    description: 'Pillar/objective name. Absent/empty while a draft.',
  })
  name?: string;

  @ApiProperty({ type: [WorkProgrammePillarTableEntity] })
  tables: WorkProgrammePillarTableEntity[];

  @ApiProperty({ type: [WorkProgrammeAssignedEntityEntity] })
  assignedEntities: WorkProgrammeAssignedEntityEntity[];
}

export class WorkProgrammesItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.WORK_PROGRAMMES] })
  type: ETemplateItemType.WORK_PROGRAMMES;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description: 'Always true — the Work Programmes element is mandatory.',
  })
  required: boolean;

  @ApiProperty({
    enum: [true],
    description:
      'Always true — Subsidiaries always have access to Work Programmes; ' +
      'the value is forced server-side.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({
    type: [WorkProgrammePillarEntity],
    description:
      'Configurable pillars/objectives (AOP-6181). Empty for legacy templates ' +
      'whose Work Programmes are fixed in code.',
  })
  pillars: WorkProgrammePillarEntity[];
}

/**
 * The "+ Add Field" element read model (AOP-6768). Carries no `label`,
 * `required` or `serialNumber` — it is a positional marker only.
 */
export class AddFieldItemEntity extends BaseTemplateItemEntity {
  @ApiProperty({ enum: [ETemplateItemType.ADD_FIELD] })
  type: ETemplateItemType.ADD_FIELD;

  @ApiProperty({
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false. Does not affect Division/Department OP Plans.',
  })
  visibleForSubsidiary: boolean;
}

/**
 * Union of per-type item entities. Text Area (`textArea`), Budget (`budget`),
 * Key Processes Table (`keyProcesses`), OP Plan Elements (`opPlanElements`),
 * Manpower Table (`manpowerTable`), Work Programmes (`workProgrammes`) and Add
 * Field (`addField`) items carry no `serialNumber` — only Subsection Name
 * elements are numbered in previews.
 */
export type TemplateItemEntity =
  | SubsectionItemEntity
  | TextAreaItemEntity
  | TableItemEntity
  | BudgetItemEntity
  | KeyProcessesTableItemEntity
  | OpPlanElementsItemEntity
  | ManpowerTableItemEntity
  | RisksMitigantsTableItemEntity
  | WorkProgrammesItemEntity
  | AddFieldItemEntity;

/**
 * Swagger `items` schema for the template-item entity union. Pair with
 * `@ApiExtraModels(SubsectionItemEntity, TextAreaItemEntity,
 * TableItemEntity, BudgetItemEntity, KeyProcessesTableItemEntity,
 * OpPlanElementsItemEntity, ManpowerTableItemEntity)` on the owning class so
 * the $refs resolve.
 */
export const TEMPLATE_ITEM_ITEMS_SCHEMA = {
  oneOf: [
    { $ref: getSchemaPath(SubsectionItemEntity) },
    { $ref: getSchemaPath(TextAreaItemEntity) },
    { $ref: getSchemaPath(TableItemEntity) },
    { $ref: getSchemaPath(BudgetItemEntity) },
    { $ref: getSchemaPath(KeyProcessesTableItemEntity) },
    { $ref: getSchemaPath(OpPlanElementsItemEntity) },
    { $ref: getSchemaPath(ManpowerTableItemEntity) },
    { $ref: getSchemaPath(RisksMitigantsTableItemEntity) },
    { $ref: getSchemaPath(WorkProgrammesItemEntity) },
    { $ref: getSchemaPath(AddFieldItemEntity) },
  ],
};

@ApiExtraModels(
  SubsectionItemEntity,
  TextAreaItemEntity,
  TableItemEntity,
  BudgetItemEntity,
  KeyProcessesTableItemEntity,
  OpPlanElementsItemEntity,
  ManpowerTableItemEntity,
  RisksMitigantsTableItemEntity,
  WorkProgrammesItemEntity,
  AddFieldItemEntity,
)
export class TemplateSectionEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description: 'Section title as ordered text/token segments.',
  })
  titleFormat: TitleFormat;

  @ApiProperty({ description: 'Stored render position (1-based).' })
  order: number;

  @ApiProperty({
    description:
      'Render-time serial number derived from position (1-based). Not stored; ' +
      'updates automatically when sections are reordered.',
  })
  serialNumber: number;

  @ApiProperty({
    description:
      'Whether the section is included in Subsidiary OP Plans. Defaults to ' +
      'false; forced true (and locked on the FE) when the section contains ' +
      'the Work Programmes element. Does not affect Division/Department OP ' +
      'Plans.',
  })
  visibleForSubsidiary: boolean;

  @ApiProperty({ type: 'array', items: TEMPLATE_ITEM_ITEMS_SCHEMA })
  items: TemplateItemEntity[];
}

export class OpPlanTemplateDetailsEntity extends OpPlanTemplateEntity {
  @ApiProperty({ type: [TemplateSectionEntity] })
  sections: TemplateSectionEntity[];

  @ApiProperty({
    description:
      'The year a preview of this template presents. Equals `year` for a ' +
      'published template; for an unpublished one — which has no year yet — ' +
      'it is the year such a template would realistically be published for, ' +
      'the current year + 1 (AOP-6995). Derived, never stored: clients render ' +
      'this instead of deciding the sample year themselves.',
  })
  previewYear: number;
}
