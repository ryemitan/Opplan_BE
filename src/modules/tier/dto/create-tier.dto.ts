import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';
import { IsUniqueArray } from '@common/validation/custom-validation-functions';

/**
 * `POST /v1/tier` payload (AOP-1234). The name is trimmed and checked for
 * case-insensitive uniqueness in the service (`TIER_NAME_EXISTS`, 274); the
 * org-level combination is validated in the service (`TIER_INVALID_ORG_LEVEL_
 * COMBINATION`, 275). Element-level shape (non-empty, valid enum, no dupes) is
 * enforced here.
 */
export class CreateTierDto {
  @ApiProperty({
    example: 'Regional Tier',
    description:
      'Tier name — unique case-insensitively across active + retired.',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({
    enum: EOrganizationalLevel,
    isArray: true,
    example: [
      EOrganizationalLevel.DIVISION,
      EOrganizationalLevel.STANDALONE_DEPARTMENT,
    ],
    description:
      'Organizational levels this tier maps to. Valid combinations: Cluster ' +
      'alone; Division and/or Standalone Department; Reporting Department ' +
      'alone; Unit alone.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(EOrganizationalLevel, { each: true })
  @IsUniqueArray()
  organizationalLevels: EOrganizationalLevel[];
}
