import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { EOrganizationalLayer } from '@common/enums/organizational-layer.enum';

/**
 * `POST /v1/tier` payload (AOP-1234, reshaped by AOP-6914). The name is trimmed
 * and checked for case-insensitive uniqueness in the service
 * (`TIER_NAME_EXISTS`, 274).
 *
 * `organizationalLayer` is a single value, so there is no combination to
 * validate — the four layers *are* the four combinations the old multi-valued
 * field permitted, which is why the former `TIER_INVALID_ORG_LEVEL_COMBINATION`
 * (275) check is gone: `@IsEnum` now makes an invalid selection unrepresentable.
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
    enum: EOrganizationalLayer,
    example: EOrganizationalLayer.FUNCTION_REPORTING_TO_EXECUTIVE,
    description: 'The organizational layer this tier sits at.',
  })
  @IsEnum(EOrganizationalLayer)
  organizationalLayer: EOrganizationalLayer;
}
