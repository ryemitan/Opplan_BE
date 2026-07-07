import { ApiExtraModels, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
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

/**
 * A Subsection Name element inside a template section's `items[]`, validated
 * on the bulk `PUT /op-plan-templates/:id` path — the single write path for
 * template content. Future element types extend this into a discriminated
 * union keyed by `type`.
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
    description:
      'Admin-entered subsection name. May be empty while the template is a ' +
      'draft; publish-time validation enforces completeness.',
  })
  @IsString()
  label: string;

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
