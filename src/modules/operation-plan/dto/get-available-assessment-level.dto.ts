import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

/**
 * Query for `GET /v1/operation-plan/available/assessment-level` (AOP-1234).
 * The OP-builder Tier Tracking Level dropdown is active-only by default; the
 * Dashboard passes `?includeRetired=true` to keep retired tiers as filter
 * options.
 */
export class GetAvailableAssessmentLevelDto {
  @ApiProperty({
    example: false,
    description:
      'Include retired tiers (Dashboard filter). Defaults to false — the ' +
      'OP-builder dropdown shows active tiers only.',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  includeRetired?: boolean;
}
