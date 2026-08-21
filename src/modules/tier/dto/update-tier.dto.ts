import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

/**
 * `PATCH /v1/tier/:id` payload (AOP-1234, reshaped by AOP-6914). Both fields are
 * optional — a partial update. When `name` is present it is trimmed and
 * re-checked for Option-A case-insensitive uniqueness in the service
 * (`TIER_NAME_EXISTS`, 274); when `organizationalLayer` is present the
 * assessment-level children are re-derived. The
 * `@ValidateIf((_o, v) => v !== null) + @IsOptional()` pair lets an explicit
 * `null` skip validation, matching the codebase update-DTO idiom.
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
    enum: EOrganizationalLayer,
    example: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
    description: 'The organizational layer this tier sits at.',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsEnum(EOrganizationalLayer)
  organizationalLayer?: EOrganizationalLayer;
}
