import { GetUnitListDto } from '@modules/unit/dto/get-unit-list.dto';
import { ApiProperty } from '@nestjs/swagger';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { IsEnum, IsInt } from 'class-validator';
import { Type } from 'class-transformer';

export class GetOpUnitsDto extends GetUnitListDto {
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
