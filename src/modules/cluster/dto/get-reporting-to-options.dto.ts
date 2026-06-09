import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString } from 'class-validator';
import { PaginationDto } from '@common/validation/common.dto';

export class GetReportingToOptionsDto extends PaginationDto {
  @ApiProperty({
    example: 1,
    description: 'Cluster id being edited (omit on create)',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  clusterId?: number;

  @ApiProperty({
    example: 'pres',
    description: 'Search text for cluster names',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;
}
