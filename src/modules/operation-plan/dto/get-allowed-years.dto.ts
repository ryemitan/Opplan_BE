import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt } from 'class-validator';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { Type } from 'class-transformer';

export class GetAllowedYearsQueryDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: 'Entity type',
    required: true,
  })
  @IsEnum(EOperationPlanEntityType)
  entityType: EOperationPlanEntityType;
}

export class GetAllowedYearsParamsDto {
  @ApiProperty({
    example: 1,
    description: 'entity id',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  entityId: number;
}
