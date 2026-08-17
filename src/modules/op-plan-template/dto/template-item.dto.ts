import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { Transform, Type, TypeOptions } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';
import {
  TITLE_FORMAT_ITEMS_SCHEMA,
  TITLE_FORMAT_TYPE_OPTIONS,
  TitleSegmentTextDto,
  TitleSegmentTokenDto,
} from '@modules/op-plan-template/dto/title-format.dto';
import { BudgetItemDto } from '@modules/op-plan-template/dto/budget-item.dto';

/**
 * A Subsection Name element inside a template section's `items[]`, validated
 * on the bulk `PUT /op-plan-templates/:id` path — the single write path for
 * template content.
 */
@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class SubsectionItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.SUBSECTION] })
  @IsIn([ETemplateItemType.SUBSECTION])
  type: ETemplateItemType.SUBSECTION;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    required: false,
    description:
      'Admin-entered subsection name. May be omitted or empty while the ' +
      'template is a draft; publish-time validation enforces completeness.',
  })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  @IsBoolean()
  required: boolean;

  @ApiProperty({
    required: false,
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted. Does not affect Division/Department OP Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'Predefined text as ordered plain-text and/or variable-token segments. ' +
      'May be empty. Tokens are picked from the provided control, never typed ' +
      'manually.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object, TITLE_FORMAT_TYPE_OPTIONS)
  predefinedText: (TitleSegmentTextDto | TitleSegmentTokenDto)[];
}

/**
 * A Text Area element inside a template section's `items[]`. Instantiates into
 * the plan-side `description` rich-text content. Unlike the Subsection Name
 * element, `label` must be non-empty already at save time (AC 2.2). Shares the
 * flat shape of the Subsection element, but `predefinedText` is plain-text
 * segments only — no variable tokens.
 */
@ApiExtraModels(TitleSegmentTextDto)
export class TextAreaItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.TEXT_AREA] })
  @IsIn([ETemplateItemType.TEXT_AREA])
  type: ETemplateItemType.TEXT_AREA;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    description:
      'Admin-entered field label (default "Description" on FE). Required and ' +
      'non-empty at save time.',
  })
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  label: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  @IsBoolean()
  required: boolean;

  @ApiProperty({
    required: false,
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted. Does not affect Division/Department OP Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: 'array',
    items: { $ref: getSchemaPath(TitleSegmentTextDto) },
    description:
      'Predefined text as ordered plain-text segments (no variable tokens). ' +
      'May be empty — an empty array prefills nothing and renders nothing in ' +
      'previews.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TitleSegmentTextDto)
  predefinedText: TitleSegmentTextDto[];
}

/**
 * A single admin-defined column of a Table element. Array position is the
 * column order — no explicit `order` field; columns are always sent whole
 * with their owning item on the bulk PUT.
 */
export class TableColumnDto {
  @ApiProperty({
    description:
      'Stable column identity (FE-generated). Used for rename/reorder and ' +
      'as the accessor seed when the element instantiates into a plan table.',
  })
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({
    description: 'Column header. Plain text, required and non-empty.',
  })
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  label: string;
}

/**
 * A customizable Table element inside a template section's `items[]`.
 * `label` is draft-optional here at the field level; the cross-item rule
 * ("a label is required on every table when a section holds two or more of
 * them") spans sibling items and is enforced at the service layer, not per
 * DTO instance.
 */
export class TableItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.TABLE] })
  @IsIn([ETemplateItemType.TABLE])
  type: ETemplateItemType.TABLE;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    required: false,
    description:
      'Admin-entered table label. Optional while the section holds a single ' +
      'table; required on every table when a section holds two or more.',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  label?: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan.',
  })
  @IsBoolean()
  required: boolean;

  @ApiProperty({
    required: false,
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted. Does not affect Division/Department OP Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: [TableColumnDto],
    description:
      'Admin-defined columns in display order (array position = column ' +
      'order). Between 1 and 11 entries.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => TableColumnDto)
  columns: TableColumnDto[];
}

/**
 * A single column of a Key Processes Table element. Dedicated (not the shared
 * `TableColumnDto`) so the `mandatory` flag stays out of the generic Table
 * element, whose DTO runs under the global `forbidNonWhitelisted` pipe.
 */
export class KeyProcessesTableColumnDto {
  @ApiProperty({
    description:
      'Stable column identity (FE-generated). Used for rename/reorder and ' +
      'as the accessor seed when the element instantiates into a plan table.',
  })
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({
    description: 'Column header. Plain text, required and non-empty.',
  })
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  label: string;

  @ApiProperty({
    description:
      'Whether the column is locked against rename/delete in the builder ' +
      '(the predefined Key Processes / Deliverables / Primary Customers ' +
      'columns). Outcomes and admin-added columns are non-mandatory.',
  })
  @IsBoolean()
  mandatory: boolean;
}

/**
 * A Key Processes Table element inside a template section's `items[]`. A
 * template-wide singleton (enforced at the service layer) that is always
 * mandatory (`required` pinned `true`, like the Budget element). `label` is an
 * optional element label; `columns` holds 1..11 entries in display order.
 */
export class KeyProcessesTableItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.KEY_PROCESSES] })
  @IsIn([ETemplateItemType.KEY_PROCESSES])
  type: ETemplateItemType.KEY_PROCESSES;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ required: false, description: 'Optional element label.' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  label?: string;

  @ApiProperty({
    enum: [true],
    description: 'Always true — the Key Processes Table cannot be optional.',
  })
  @Equals(true)
  required: true;

  @ApiProperty({
    required: false,
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted. Does not affect Division/Department OP Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: [KeyProcessesTableColumnDto],
    description:
      'Columns in display order (array position = column order). Seeded with ' +
      'the predefined columns and extended with admin-added ones. Between 1 ' +
      'and 11 entries.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => KeyProcessesTableColumnDto)
  columns: KeyProcessesTableColumnDto[];
}

/**
 * An OP Plan Elements element inside a template section's `items[]`. A
 * template-wide singleton (enforced at the service layer) that is always
 * mandatory (`required` pinned `true`, like the Budget element). `label` is an
 * optional element label. Carries no payload — the initiative/programme/
 * project/key-activity/activity hierarchy is fixed in code and not configured
 * in the template.
 */
export class OpPlanElementsItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.OP_PLAN_ELEMENTS] })
  @IsIn([ETemplateItemType.OP_PLAN_ELEMENTS])
  type: ETemplateItemType.OP_PLAN_ELEMENTS;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ required: false, description: 'Optional element label.' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  label?: string;

  @ApiProperty({
    enum: [true],
    description:
      'Always true — the OP Plan Elements element cannot be optional.',
  })
  @Equals(true)
  required: true;

  @ApiProperty({
    required: false,
    description:
      'Must not be true — OP Plan Elements are incompatible with Subsidiary ' +
      'OP Plans (rejected at save time).',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;
}

/**
 * A single column of a Work Programmes pillar table. Dedicated (not the shared
 * `TableColumnDto`) so the optional `tooltip` stays out of the generic Table
 * element, whose DTO runs under the global `forbidNonWhitelisted` pipe.
 */
export class WorkProgrammePillarColumnDto {
  @ApiProperty({
    description:
      'Stable column identity (FE-generated). Used for rename/reorder and ' +
      'as the accessor seed when the element instantiates into a plan table.',
  })
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({
    description: 'Column header. Plain text, required and non-empty.',
  })
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  label: string;

  @ApiProperty({
    required: false,
    description:
      'Optional help text shown via the column info icon (AC 4.3.2.2).',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  tooltip?: string;
}

/**
 * A single table within a Work Programmes pillar/objective. `label` is a
 * title-format value object (ordered text/token segments) so it can embed the
 * `ASSIGNED_ENTITY_SHORT_NAMES` variable; it is draft-optional here (publish-
 * time validation enforces completeness). `columns` holds 1..11 entries.
 */
@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class WorkProgrammePillarTableDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ description: 'Position within the pillar (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    required: false,
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'Table label as ordered plain-text and/or variable-token segments. May ' +
      'embed the assigned-entities variable. Draft-optional; publish-time ' +
      'validation enforces a non-empty label. Tokens are picked from the ' +
      'provided control, never typed manually.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object, TITLE_FORMAT_TYPE_OPTIONS)
  label?: (TitleSegmentTextDto | TitleSegmentTokenDto)[];

  @ApiProperty({
    description:
      'Whether users must fill at least one row before submitting the OP ' +
      'Plan. Defaults to false (optional).',
  })
  @IsBoolean()
  required: boolean;

  @ApiProperty({
    type: [WorkProgrammePillarColumnDto],
    description:
      'Admin-defined columns in display order (array position = column ' +
      'order). Between 1 and 11 entries.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => WorkProgrammePillarColumnDto)
  columns: WorkProgrammePillarColumnDto[];
}

/**
 * An organizational entity assigned to a pillar/objective. Stored as a typed
 * pair because org-entity ids are not globally unique across the Division/
 * Department/Subsidiary tables — `entityType` disambiguates the id.
 */
export class WorkProgrammeAssignedEntityDto {
  @ApiProperty({
    description: 'Organizational entity id (scoped by entityType).',
  })
  @IsInt()
  @Min(1)
  id: number;

  @ApiProperty({
    enum: EOperationPlanEntityType,
    description: 'Which organizational table the id belongs to.',
  })
  @IsEnum(EOperationPlanEntityType)
  entityType: EOperationPlanEntityType;
}

/**
 * A configurable pillar/objective inside the Work Programmes element. `name`
 * is draft-optional here at the field level (publish-time validation enforces
 * non-empty, AC 3.1.1). `tables` holds 1..999 tables; `assignedEntities` may
 * be empty (a new pillar defaults to no assignments, AC 5.3).
 */
export class WorkProgrammePillarDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ description: 'Position within the element (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    required: false,
    description:
      'Pillar/objective name. Plain text — draft-optional; publish-time ' +
      'validation enforces a non-empty name.',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  name?: string;

  @ApiProperty({
    type: [WorkProgrammePillarTableDto],
    description: 'One or more tables in display order. Between 1 and 999.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(999)
  @ValidateNested({ each: true })
  @Type(() => WorkProgrammePillarTableDto)
  tables: WorkProgrammePillarTableDto[];

  @ApiProperty({
    type: [WorkProgrammeAssignedEntityDto],
    description:
      'Organizational entities assigned to this pillar (default empty). ' +
      'Capped at 999 — comfortably above the total active org-entity count.',
  })
  @IsArray()
  @ArrayMaxSize(999)
  @ValidateNested({ each: true })
  @Type(() => WorkProgrammeAssignedEntityDto)
  assignedEntities: WorkProgrammeAssignedEntityDto[];
}

/**
 * A Work Programmes element inside a template section's `items[]`. A
 * template-wide singleton (enforced at the service layer) with no element-level
 * mandatory/optional setting (AOP-6978) — requiredness is configured per
 * pillar/objective table against its assigned organizational entities.
 * `label` is an optional element label. `pillars` is the configurable
 * structure (AOP-6181): an ordered list of pillars/objectives with their
 * tables/columns and assigned org entities. Optional — an absent or empty
 * `pillars` means the legacy hardcoded work-programmes block is materialized
 * (dispatch-by-presence); published 2027+ templates always carry ≥1 pillar
 * (publish-time validated).
 */
export class WorkProgrammesItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.WORK_PROGRAMMES] })
  @IsIn([ETemplateItemType.WORK_PROGRAMMES])
  type: ETemplateItemType.WORK_PROGRAMMES;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ required: false, description: 'Optional element label.' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  label?: string;

  @ApiProperty({
    required: false,
    deprecated: true,
    description:
      'Ignored (AOP-6978). The Work Programmes element has no element-level ' +
      'mandatory/optional setting — requiredness lives on each pillar table ' +
      '(`pillars[].tables[].required`). Accepted for backwards compatibility ' +
      'with clients that still send it.',
  })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiProperty({
    required: false,
    description:
      'Always true — Subsidiaries always have access to Work Programmes; ' +
      'any sent value is silently forced to true server-side.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    required: false,
    type: [WorkProgrammePillarDto],
    description:
      'Configurable pillars/objectives (AOP-6181). Absent or empty means the ' +
      'legacy hardcoded work programmes are used. Between 0 and 999 entries.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(999)
  @ValidateNested({ each: true })
  @Type(() => WorkProgrammePillarDto)
  pillars?: WorkProgrammePillarDto[];
}

export class ManpowerTableColumnDto {
  @ApiProperty({
    description:
      'Stable column identity (FE-generated). Used for rename/reorder and ' +
      'as the accessor seed when the element instantiates into a plan table.',
  })
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({
    description:
      'Column header. Plain text, required and non-empty. Predefined headers ' +
      'carry dynamic/year tokens (e.g. `{Organization Entity Short Name}`, ' +
      '`Total {OP Year}`) as plain-label text resolved by the FE.',
  })
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  label: string;

  @ApiProperty({
    description:
      'Whether the column is locked against rename/reorder/delete in the ' +
      'builder (the predefined columns). Admin-added columns are ' +
      'non-mandatory.',
  })
  @IsBoolean()
  mandatory: boolean;
}

/**
 * A Manpower Table element inside a template section's `items[]`. A
 * template-wide singleton (enforced at the service layer) that is always
 * mandatory (`required` pinned `true`, like the Budget element). `label` is an
 * optional element label; `columns` holds 1..11 entries in display order.
 */
export class ManpowerTableItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.MANPOWER_TABLE] })
  @IsIn([ETemplateItemType.MANPOWER_TABLE])
  type: ETemplateItemType.MANPOWER_TABLE;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ required: false, description: 'Optional element label.' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  label?: string;

  @ApiProperty({
    enum: [true],
    description: 'Always true — the Manpower Table cannot be optional.',
  })
  @Equals(true)
  required: true;

  @ApiProperty({
    required: false,
    description:
      'Must not be true — the Manpower Table is incompatible with ' +
      'Subsidiary OP Plans (rejected at save time).',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: [ManpowerTableColumnDto],
    description:
      'Columns in display order (array position = column order). Seeded with ' +
      'the predefined columns and extended with admin-added ones. Between 1 ' +
      'and 11 entries.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => ManpowerTableColumnDto)
  columns: ManpowerTableColumnDto[];
}

/**
 * A single column of a Risks and Mitigants Table element. Dedicated (not the
 * shared `TableColumnDto`) so the `mandatory` flag stays out of the generic
 * Table element, whose DTO runs under the global `forbidNonWhitelisted` pipe.
 */
export class RisksMitigantsTableColumnDto {
  @ApiProperty({
    description:
      'Stable column identity (FE-generated). Used for rename/reorder and ' +
      'as the accessor seed when the element instantiates into a plan table.',
  })
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({
    description: 'Column header. Plain text, required and non-empty.',
  })
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  label: string;

  @ApiProperty({
    description:
      'Whether the column is locked against rename/reorder/delete in the ' +
      'builder (the predefined Risks / Mitigants columns). Admin-added ' +
      'columns are non-mandatory.',
  })
  @IsBoolean()
  mandatory: boolean;
}

/**
 * A Risks and Mitigants Table element inside a template section's `items[]`. A
 * template-wide singleton (enforced at the service layer). Unlike the Budget /
 * Key Processes / Manpower elements, `required` is admin-configurable (default
 * optional, FE-seeded) — not pinned `true`. `label` is an optional element
 * label; `columns` holds 2..11 entries in display order (two predefined
 * mandatory columns plus admin-added ones).
 */
export class RisksMitigantsTableItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.RISKS_MITIGANTS_TABLE] })
  @IsIn([ETemplateItemType.RISKS_MITIGANTS_TABLE])
  type: ETemplateItemType.RISKS_MITIGANTS_TABLE;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ required: false, description: 'Optional element label.' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  label?: string;

  @ApiProperty({
    description:
      'Whether the element must be filled before submitting the OP Plan. ' +
      'Admin-configurable — defaults to optional (false) on the FE.',
  })
  @IsBoolean()
  required: boolean;

  @ApiProperty({
    required: false,
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted. Does not affect Division/Department OP Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: [RisksMitigantsTableColumnDto],
    description:
      'Columns in display order (array position = column order). Seeded with ' +
      'the two predefined columns and extended with admin-added ones. Between ' +
      '2 and 11 entries.',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => RisksMitigantsTableColumnDto)
  columns: RisksMitigantsTableColumnDto[];
}

/**
 * A "+ Add Field" element inside a template section's `items[]` (AOP-6768).
 * Carries no configuration — no `label`, no `required` (it is never
 * mandatory/optional) — only its identity and position. Validated on the bulk
 * `PUT /op-plan-templates/:id` path; at most one per section (service layer).
 */
export class AddFieldItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.ADD_FIELD] })
  @IsIn([ETemplateItemType.ADD_FIELD])
  type: ETemplateItemType.ADD_FIELD;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    required: false,
    description:
      'Whether the element is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted. Does not affect Division/Department OP Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;
}

/**
 * Shared `@Type` options for the `type`-discriminated `items[]` union on
 * template sections. An entry whose `type` matches no subtype falls back to a
 * plain object, which class-validator rejects (`forbidUnknownValues`) — so an
 * unknown element type is a validation error, not a silent pass-through.
 */
export const TEMPLATE_ITEM_TYPE_OPTIONS: TypeOptions = {
  discriminator: {
    property: 'type',
    subTypes: [
      { value: SubsectionItemDto, name: ETemplateItemType.SUBSECTION },
      { value: TextAreaItemDto, name: ETemplateItemType.TEXT_AREA },
      { value: TableItemDto, name: ETemplateItemType.TABLE },
      { value: BudgetItemDto, name: ETemplateItemType.BUDGET },
      {
        value: KeyProcessesTableItemDto,
        name: ETemplateItemType.KEY_PROCESSES,
      },
      {
        value: OpPlanElementsItemDto,
        name: ETemplateItemType.OP_PLAN_ELEMENTS,
      },
      {
        value: ManpowerTableItemDto,
        name: ETemplateItemType.MANPOWER_TABLE,
      },
      {
        value: RisksMitigantsTableItemDto,
        name: ETemplateItemType.RISKS_MITIGANTS_TABLE,
      },
      {
        value: WorkProgrammesItemDto,
        name: ETemplateItemType.WORK_PROGRAMMES,
      },
      { value: AddFieldItemDto, name: ETemplateItemType.ADD_FIELD },
    ],
  },
  keepDiscriminatorProperty: true,
};

/**
 * Swagger `items` schema for the template-item union on request DTOs. Pair
 * with `@ApiExtraModels(SubsectionItemDto, TextAreaItemDto, TableItemDto,
 * BudgetItemDto, KeyProcessesTableItemDto, OpPlanElementsItemDto,
 * ManpowerTableItemDto)` on the owning class so the $refs resolve.
 */
export const TEMPLATE_ITEM_DTO_ITEMS_SCHEMA = {
  oneOf: [
    { $ref: getSchemaPath(SubsectionItemDto) },
    { $ref: getSchemaPath(TextAreaItemDto) },
    { $ref: getSchemaPath(TableItemDto) },
    { $ref: getSchemaPath(BudgetItemDto) },
    { $ref: getSchemaPath(KeyProcessesTableItemDto) },
    { $ref: getSchemaPath(OpPlanElementsItemDto) },
    { $ref: getSchemaPath(ManpowerTableItemDto) },
    { $ref: getSchemaPath(RisksMitigantsTableItemDto) },
    { $ref: getSchemaPath(WorkProgrammesItemDto) },
    { $ref: getSchemaPath(AddFieldItemDto) },
  ],
};
