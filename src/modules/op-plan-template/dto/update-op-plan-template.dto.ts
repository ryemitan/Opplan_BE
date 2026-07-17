import { ApiExtraModels, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsArray,
  IsBoolean,
  ValidateNested,
  IsOptional,
  IsInt,
  Min,
  ArrayNotEmpty,
} from 'class-validator';
import {
  TITLE_FORMAT_ITEMS_SCHEMA,
  TITLE_FORMAT_TYPE_OPTIONS,
  TitleSegmentTextDto,
  TitleSegmentTokenDto,
} from '@modules/op-plan-template/dto/title-format.dto';
import {
  SubsectionItemDto,
  TextAreaItemDto,
  TableItemDto,
  KeyProcessesTableItemDto,
  OpPlanElementsItemDto,
  ManpowerTableItemDto,
  RisksMitigantsTableItemDto,
  WorkProgrammesItemDto,
  AddFieldItemDto,
  TEMPLATE_ITEM_DTO_ITEMS_SCHEMA,
  TEMPLATE_ITEM_TYPE_OPTIONS,
} from '@modules/op-plan-template/dto/template-item.dto';
import { BudgetItemDto } from '@modules/op-plan-template/dto/budget-item.dto';

@ApiExtraModels(
  TitleSegmentTextDto,
  TitleSegmentTokenDto,
  SubsectionItemDto,
  TextAreaItemDto,
  TableItemDto,
  BudgetItemDto,
  KeyProcessesTableItemDto,
  OpPlanElementsItemDto,
  ManpowerTableItemDto,
  RisksMitigantsTableItemDto,
  WorkProgrammesItemDto,
  AddFieldItemDto,
)
class OpPlanTemplateSectionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ type: 'array', items: TITLE_FORMAT_ITEMS_SCHEMA })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => Object, TITLE_FORMAT_TYPE_OPTIONS)
  titleFormat: (TitleSegmentTextDto | TitleSegmentTokenDto)[];

  @ApiProperty({ description: 'Render position (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({
    required: false,
    description:
      'Whether the section is included in Subsidiary OP Plans. Defaults to ' +
      'false when omitted; forced true server-side when the section contains ' +
      'the Work Programmes element. Does not affect Division/Department OP ' +
      'Plans.',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  // Discriminated union keyed by `type`. Future element tickets
  // (free fields) add their subtypes to TEMPLATE_ITEM_TYPE_OPTIONS.
  @ApiProperty({ type: 'array', items: TEMPLATE_ITEM_DTO_ITEMS_SCHEMA })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object, TEMPLATE_ITEM_TYPE_OPTIONS)
  items: (
    | SubsectionItemDto
    | TextAreaItemDto
    | TableItemDto
    | BudgetItemDto
    | KeyProcessesTableItemDto
    | OpPlanElementsItemDto
    | ManpowerTableItemDto
    | RisksMitigantsTableItemDto
    | WorkProgrammesItemDto
    | AddFieldItemDto
  )[];
}

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class UpdateOpPlanTemplateDto {
  @ApiProperty()
  @IsString()
  @Transform(({ value }) => value?.trim?.())
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    nullable: true,
    required: false,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object, TITLE_FORMAT_TYPE_OPTIONS)
  opPlanTitleFormat?: (TitleSegmentTextDto | TitleSegmentTokenDto)[] | null;

  @ApiProperty({ type: [OpPlanTemplateSectionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OpPlanTemplateSectionDto)
  sections: OpPlanTemplateSectionDto[];
}
