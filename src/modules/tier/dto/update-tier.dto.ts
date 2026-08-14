import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';
import { IsUniqueArray } from '@common/validation/custom-validation-functions';

/**
 * `PATCH /v1/tier/:id` payload (AOP-1234). Both fields are optional — a partial
 * update. When `name` is present it is trimmed and re-checked for Option-A
 * case-insensitive uniqueness in the service (`TIER_NAME_EXISTS`, 274); when
 * `organizationalLevels` is present the combination is validated in the service
 * (`TIER_INVALID_ORG_LEVEL_COMBINATION`, 275) and the assessment-level children
 * are re-derived. Element-level shape (non-empty, valid enum, no dupes) is
 * enforced here. The `@ValidateIf((_o, v) => v !== null) + @IsOptional()` pair
 * lets an explicit `null` skip validation, matching the codebase update-DTO idiom.
 */
export class UpdateTierDto {
  @ApiProperty({
    example: 'Regional Tier',
    description:
      'Tier name — unique case-insensitively across active + retired.',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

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
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(EOrganizationalLevel, { each: true })
  @IsUniqueArray()
  organizationalLevels?: EOrganizationalLevel[];
}
