import { ApiExtraModels, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsArray, ValidateNested } from 'class-validator';
import {
  TITLE_FORMAT_ITEMS_SCHEMA,
  TITLE_FORMAT_TYPE_OPTIONS,
  TitleSegmentTextDto,
  TitleSegmentTokenDto,
} from '@modules/op-plan-template/dto/title-format.dto';

@ApiExtraModels(TitleSegmentTextDto, TitleSegmentTokenDto)
export class UpdateOpPlanTemplateSectionDto {
  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'New section title as an ordered list of segments — free text and/or ' +
      'variable tokens. Must be unique within the template.',
    example: [
      { kind: 'text', value: 'Budget ' },
      { kind: 'token', token: 'CURRENT_YEAR' },
    ],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => Object, TITLE_FORMAT_TYPE_OPTIONS)
  titleFormat: (TitleSegmentTextDto | TitleSegmentTokenDto)[];
}
