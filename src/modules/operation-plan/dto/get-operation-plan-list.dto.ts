import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import {
  EOperationPlanAdminTab,
  EOperationPlanFilter,
} from '@common/enums/operation-plan.enum';
import { PaginationDto } from '@common/validation/common.dto';

export class GetOperationPlanListDto extends PaginationDto {
  @ApiProperty({
    example: EOperationPlanFilter.ACTIVE,
    description: `${Object.values(EOperationPlanFilter).join()}`,
    required: true,
  })
  @IsEnum(EOperationPlanFilter)
  opPlanFilter: EOperationPlanFilter;

  @ApiProperty({
    example: EOperationPlanAdminTab.MY_OP_PLANS,
    description: `admin tab type`,
    required: false,
  })
  @IsOptional()
  @IsEnum(EOperationPlanAdminTab)
  adminTabType: EOperationPlanAdminTab | null;
}
