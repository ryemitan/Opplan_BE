import { ApiExtraModels, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsArray,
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

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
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

  // TODO(templates): type as TemplateItem[] with @ValidateNested once the
  // element tickets define item structure (Budget/Manpower/OP Plan Elements/
  // Key Processes/Work Programmes + free fields). Currently accepted as-is with
  // no per-item validation. See template-structure-proposal.md §3.2–3.3.
  @ApiProperty({ type: [Object] })
  @IsArray()
  items: Record<string, unknown>[];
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
