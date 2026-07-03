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
export class CreateOpPlanTemplateSectionDto {
  @ApiProperty({
    type: 'array',
    items: TITLE_FORMAT_ITEMS_SCHEMA,
    description:
      'Section title as an ordered list of segments — free text and/or ' +
      'variable tokens (e.g. CURRENT_YEAR, ORG_FULL_NAME). Tokens are picked ' +
      'from the provided control, never typed manually.',
    example: [
      { kind: 'text', value: 'Overview of the ' },
      { kind: 'token', token: 'ORG_SHORT_NAME' },
      { kind: 'text', value: ' Division' },
    ],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => Object, TITLE_FORMAT_TYPE_OPTIONS)
  titleFormat: (TitleSegmentTextDto | TitleSegmentTokenDto)[];
}
