import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { EDepartmentType } from '@common/enums/department';

/**
 * AOP-7082 — request payload for demoting a Division to a Department (or
 * Management Unit). P5 shipped a `clusterId` XOR `divisionId` placement; the new
 * AC replace that with an admin-chosen successor type (4.b.1), a **required**
 * cluster plus an **optional** parent division (4.b.2), a global unit-placement
 * choice (6) and the missing-OP-plan acknowledgement (4.a).
 *
 * The XOR is deliberately gone, not relaxed: `{ clusterId, divisionId }` used to
 * be a 400 and is now the valid "reports to a Division" payload. That matches the
 * rest of the product — the ordinary department-create path already accepts both
 * and validates each independently — so the conversion no longer diverges from it.
 *
 * The remaining placement invariants (target division must be active, must not be
 * the source Division, must belong to `clusterId`) are not expressible in
 * class-validator and are enforced by the service with `INVALID_TARGET_PLACEMENT`.
 */
export class ConvertDivisionToDepartmentDto {
  @ApiProperty({
    enum: EDepartmentType,
    example: EDepartmentType.DEPARTMENT,
    description:
      'What the Division is demoted into — a Department or a Management Unit (AC 4.b.1)',
    required: true,
  })
  @IsEnum(EDepartmentType)
  targetType: EDepartmentType;

  @ApiProperty({
    example: 1,
    description:
      'Target cluster the successor is created in. Required; the FE pre-fills the Division’s current cluster (AC 4.b.2)',
    required: true,
  })
  // No `@Type(() => Number)` on purpose: this is a JSON body (numbers arrive as
  // numbers), and the coercion would turn `true` into 1 — silently placing the
  // successor in cluster 1 after the source is already archived.
  @IsInt()
  @Min(1)
  clusterId: number;

  @ApiProperty({
    example: 1,
    description:
      'Optional parent Division the successor reports to. Must be active and belong to `clusterId` (AC 4.b.2)',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  divisionId?: number;

  @ApiProperty({
    example: false,
    description:
      'When true the Units stay on the archived Division (and remain active) instead of moving to the successor. Global choice — it applies to every Unit. Defaults to false (reassign).',
    required: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  keepUnitsOnDivision?: boolean;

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
