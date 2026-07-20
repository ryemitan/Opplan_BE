import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

/**
 * Query for `GET /v1/op-plan-templates/:id/preview` — the division / department
 * / subsidiary the Platform Administrator selected to populate the preview
 * (AOP-6614 AC 2.1).
 */
export class PreviewOpPlanTemplateQueryDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `Entity type to render the preview for (${Object.values(
      EOperationPlanEntityType,
    ).join()})`,
    required: true,
  })
  @IsEnum(EOperationPlanEntityType)
  entityType: EOperationPlanEntityType;

  @ApiProperty({ example: 1, description: 'Entity id', required: true })
  @Type(() => Number)
  @IsInt()
  entityId: number;
}
