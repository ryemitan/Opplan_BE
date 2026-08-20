import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

/**
 * AOP-6910 — request payload for promoting a Department (or Management Unit) to
 * a Division. The endpoint was body-less in P4; the new AC add an admin-chosen
 * target cluster (4.b/4.c.i), a global unit-placement choice (6) and the
 * missing-OP-plan acknowledgement (4.a).
 */
export class ConvertDepartmentToDivisionDto {
  @ApiProperty({
    example: 1,
    description: 'Target cluster the new Division is created in',
    required: true,
  })
  // No `@Type(() => Number)` here on purpose: this is a JSON body (numbers
  // arrive as numbers), and the coercion would turn `true` into 1 — silently
  // placing the new Division in cluster 1 after the source is already archived.
  @IsInt()
  @Min(1)
  clusterId: number;

  @ApiProperty({
    example: false,
    description:
      'When true the Units stay on the archived source (and remain active) instead of moving to the new Division. Global choice — it applies to every Unit. Defaults to false (reassign).',
    required: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  keepUnitsOnDepartment?: boolean;

  @ApiProperty({
    example: false,
    description:
      'Set to true to proceed after the preflight reported OP-plan years missing between 2024 and the current year. Defaults to false.',
    required: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  acknowledgeMissingPlans?: boolean;
}
