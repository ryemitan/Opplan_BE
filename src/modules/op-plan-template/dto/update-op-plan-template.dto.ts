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
import { SubsectionItemDto } from '@modules/op-plan-template/dto/template-item.dto';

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

  // Typed as SubsectionItemDto[] — the only element type today. Future
  // element tickets (Budget/Manpower/OP Plan Elements/Key Processes/Work
  // Programmes + free fields) extend this into a discriminated union.
  @ApiProperty({ type: [SubsectionItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubsectionItemDto)
  items: SubsectionItemDto[];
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
