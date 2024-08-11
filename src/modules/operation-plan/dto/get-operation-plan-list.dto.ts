import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { EOperationPlanFilter } from '@common/enums/operation-plan.enum';
import { PaginationDto } from '@common/validation/common.dto';

export class GetOperationPlanListDto extends PaginationDto {
  @ApiProperty({
    example: EOperationPlanFilter.ACTIVE,
    description: `${Object.values(EOperationPlanFilter).join()}`,
    required: true,
  })
  @IsEnum(EOperationPlanFilter)
  opPlanFilter: EOperationPlanFilter;
}
