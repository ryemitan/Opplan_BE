import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import {
  EOperationPlanAdminTab,
  EOperationPlanFilter,
} from '@common/enums/operation-plan.enum';
import { PaginationDto } from '@common/validation/common.dto';

export class GetOperationPlanListDto extends PaginationDto {
  @ApiProperty({
    example: 'draft',
    description:
      'Search operational plans by title or status. Case-insensitive partial match; minimum 2 characters.',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  search?: string;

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
