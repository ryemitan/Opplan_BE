import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt } from 'class-validator';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { Type } from 'class-transformer';

export class CreateOperationPlanDto {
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

  @ApiProperty({
    example: 2023,
    description: 'year',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  year: number;
}

export class CreateOperationPlanFromCopyDto {
  @ApiProperty({
    example: 2023,
    description: 'year',
    required: true,
  })
  @Type(() => Number)
  @IsInt()
  year: number;
}
