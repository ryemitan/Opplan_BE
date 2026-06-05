import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

export class ValidateReportingToDto {
  @ApiProperty({
    example: 1,
    description: 'Proposed parent cluster id',
  })
  @Type(() => Number)
  @IsInt()
  reportingToClusterId: number;

  @ApiProperty({
    example: 2,
    description: 'Cluster being edited (omit on create)',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  clusterId?: number;
}
