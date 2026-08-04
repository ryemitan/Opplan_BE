import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min, ValidateIf } from 'class-validator';

/**
 * AOP-4875 P5 — target placement for a Division -> Department demotion:
 * exactly one of `clusterId` (standalone department) XOR `divisionId`
 * (department reporting to that division).
 *
 * The `@ValidateIf` pair makes each field required when the other is absent
 * (neither provided -> both report validation errors). The both-provided case
 * cannot be expressed in class-validator alone and is rejected by the service
 * with `INVALID_TARGET_PLACEMENT`.
 */
export class ConvertDivisionToDepartmentDto {
  @ApiProperty({
    example: 1,
    description:
      'Target cluster for a standalone department (mutually exclusive with divisionId)',
    required: false,
  })
  @ValidateIf((o: ConvertDivisionToDepartmentDto) => o.divisionId === undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  clusterId?: number;

  @ApiProperty({
    example: 1,
    description:
      'Target parent division for a reporting department (mutually exclusive with clusterId)',
    required: false,
  })
  @ValidateIf((o: ConvertDivisionToDepartmentDto) => o.clusterId === undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  divisionId?: number;
}
