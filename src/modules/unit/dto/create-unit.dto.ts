import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  Matches,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Association } from '@modules/unit/enums/association.enum';
import { ALPHANUMERIC_WITH_SPECIAL_AND_SPACE_REGEX } from '@common/validation/constants';
import { Transform } from 'class-transformer';

export class CreateUnitDto {
  @Matches(ALPHANUMERIC_WITH_SPECIAL_AND_SPACE_REGEX, {
    message: 'Short name must be alphanumeric',
  })
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  readonly shortName: string;

  @Matches(ALPHANUMERIC_WITH_SPECIAL_AND_SPACE_REGEX, {
    message: 'Full name must be alphanumeric',
  })
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  readonly fullName: string;

  @ApiProperty({
    enum: Association,
    example: Association.Department,
  })
  @IsEnum(Association)
  readonly association: Association;

  @IsInt()
  @Min(1)
  readonly associationId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  readonly headOfUnitId?: number;
}
