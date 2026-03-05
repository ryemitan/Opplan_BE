import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { PaginationDto } from '@common/validation/common.dto';

export class GetUnitByEntityTypeDto extends PaginationDto {
  @ApiProperty({
    example: EOperationPlanEntityType.DEPARTMENT,
    description: `entity type: ${Object.values(EOperationPlanEntityType).join(' ,')}`,
    enum: EOperationPlanEntityType,
    required: true,
  })
  @IsEnum(EOperationPlanEntityType)
  entityType: EOperationPlanEntityType;

  @ApiProperty({
    example: 'test',
    description: 'unit name',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;
}
