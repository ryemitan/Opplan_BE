import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt } from 'class-validator';

export class OPCopyDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `entity type(${Object.values(EOperationPlanEntityType).join()})`,
    required: true,
  })
  @IsEnum(EOperationPlanEntityType)
  entityType: EOperationPlanEntityType;

  @ApiProperty({
    example: 1,
    description: 'entity id',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  entityId: number;
}
