import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt } from 'class-validator';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { EDepartmentType } from '@common/enums/department';
import { Type } from 'class-transformer';

export class CreateOperationPlanDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `entity type(${Object.values(EOperationPlanEntityType).join()})`,
    required: true,
  })
  @IsEnum(EDepartmentType)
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
