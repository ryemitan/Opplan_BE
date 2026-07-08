import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { Transform, Type, TypeOptions } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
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
 * element, `label` must be non-empty already at save time (AC 2.2) and
 * `predefinedText` is plain text with no variable tokens.
 */
export class DescriptionItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.DESCRIPTION] })
  @IsIn([ETemplateItemType.DESCRIPTION])
  type: ETemplateItemType.DESCRIPTION;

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
    description:
      'Predefined plain text that prefills into OP Plans. No variable ' +
      'tokens. Empty string = none.',
  })
  @IsString()
  predefinedText: string;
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
      { value: DescriptionItemDto, name: ETemplateItemType.DESCRIPTION },
      { value: BudgetItemDto, name: ETemplateItemType.BUDGET },
    ],
  },
  keepDiscriminatorProperty: true,
};

/**
 * Swagger `items` schema for the template-item union on request DTOs. Pair
 * with `@ApiExtraModels(SubsectionItemDto, DescriptionItemDto, BudgetItemDto)`
 * on the owning class so the $refs resolve.
 */
export const TEMPLATE_ITEM_DTO_ITEMS_SCHEMA = {
  oneOf: [
    { $ref: getSchemaPath(SubsectionItemDto) },
    { $ref: getSchemaPath(DescriptionItemDto) },
    { $ref: getSchemaPath(BudgetItemDto) },
  ],
};
