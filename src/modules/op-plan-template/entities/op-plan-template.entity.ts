import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { EOpPlanTemplateStatus } from '@modules/op-plan-template/enums/op-plan-template-status.enum';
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
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class SubsectionItemEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.SUBSECTION] })
  type: ETemplateItemType.SUBSECTION;

  @ApiProperty({ description: 'Stored position within the section (1-based).' })
  order: number;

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

export class DescriptionItemEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.DESCRIPTION] })
  type: ETemplateItemType.DESCRIPTION;

  @ApiProperty({ description: 'Stored position within the section (1-based).' })
  order: number;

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
      'Predefined plain text that prefills into OP Plans. No variable ' +
      'tokens. Empty string = none.',
  })
  predefinedText: string;
}

export class BudgetItemEntity {
  @ApiProperty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.BUDGET] })
  type: ETemplateItemType.BUDGET;

  @ApiProperty({ description: 'Stored position within the section (1-based).' })
  order: number;

  @ApiProperty({ description: 'Optional element label. Empty string = none.' })
  label: string;

  @ApiProperty({
    description: 'Always true — the Budget element is mandatory.',
  })
  required: boolean;

  @ApiProperty({
    type: [Object],
    description:
      'Dynamic categories (Revenue/Expenditure, many of each) plus the fixed ' +
      'Capital Expenditure category, each with their groups/sub-groups/fields.',
  })
  categories: TemplateBudgetCategory[];
}

/**
 * Union of per-type item entities. Text Area (`description`) and Budget
 * (`budget`) items carry no `serialNumber` — only Subsection Name elements are
 * numbered in previews.
 */
export type TemplateItemEntity =
  | SubsectionItemEntity
  | DescriptionItemEntity
  | BudgetItemEntity;

/**
 * Swagger `items` schema for the template-item entity union. Pair with
 * `@ApiExtraModels(SubsectionItemEntity, DescriptionItemEntity, BudgetItemEntity)`
 * on the owning class so the $refs resolve.
 */
export const TEMPLATE_ITEM_ITEMS_SCHEMA = {
  oneOf: [
    { $ref: getSchemaPath(SubsectionItemEntity) },
    { $ref: getSchemaPath(DescriptionItemEntity) },
    { $ref: getSchemaPath(BudgetItemEntity) },
  ],
};

@ApiExtraModels(SubsectionItemEntity, DescriptionItemEntity, BudgetItemEntity)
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

  @ApiProperty({ type: 'array', items: TEMPLATE_ITEM_ITEMS_SCHEMA })
  items: TemplateItemEntity[];
}

export class OpPlanTemplateDetailsEntity extends OpPlanTemplateEntity {
  @ApiProperty({ type: [TemplateSectionEntity] })
  sections: TemplateSectionEntity[];
}
