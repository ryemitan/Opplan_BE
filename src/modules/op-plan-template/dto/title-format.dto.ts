import { ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { TypeOptions } from 'class-transformer';
import { IsEnum, IsIn, IsNotEmpty, IsString } from 'class-validator';
import { ETemplateTitleToken } from '@modules/op-plan-template/enums/template-title-token.enum';

export class TitleSegmentTextDto {
  @ApiProperty({ enum: ['text'] })
  @IsIn(['text'])
  kind: 'text';

  @ApiProperty({ description: 'Free-text segment content.' })
  @IsString()
  @IsNotEmpty()
  value: string;
}

export class TitleSegmentTokenDto {
  @ApiProperty({ enum: ['token'] })
  @IsIn(['token'])
  kind: 'token';

  @ApiProperty({
    enum: ETemplateTitleToken,
    description:
      'Variable picked from the provided control — never typed manually.',
  })
  @IsEnum(ETemplateTitleToken)
  token: ETemplateTitleToken;
}

/**
 * Shared `@Type` options for a discriminated-union `TitleSegment[]` (free text
 * and/or variable tokens). Reused for both the OP-plan title format and section
 * title formats so the two stay structurally identical.
 */
export const TITLE_FORMAT_TYPE_OPTIONS: TypeOptions = {
  discriminator: {
    property: 'kind',
    subTypes: [
      { value: TitleSegmentTextDto, name: 'text' },
      { value: TitleSegmentTokenDto, name: 'token' },
    ],
  },
  keepDiscriminatorProperty: true,
};

/**
 * Swagger `items` schema for a `TitleSegment[]` array property — a
 * text-or-token union. Pair with `@ApiExtraModels(TitleSegmentTextDto,
 * TitleSegmentTokenDto)` on the owning class so the $refs resolve.
 */
export const TITLE_FORMAT_ITEMS_SCHEMA = {
  oneOf: [
    { $ref: getSchemaPath(TitleSegmentTextDto) },
    { $ref: getSchemaPath(TitleSegmentTokenDto) },
  ],
};
