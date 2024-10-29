import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';
import { EProgressReportingType } from '@modules/progress-reporting/enums/progress-reporting-type.enum';

export class ProgressReportingListDto {
  @ApiProperty({
    example: EProgressReportingType.INTERVAL,
    description: 'Type of activities',
    required: false,
  })
  @IsEnum(EProgressReportingType)
  @IsOptional()
  type?: EProgressReportingType;

  @ApiProperty({
    example: 2024,
    description: 'year of operational plans',
    required: false,
  })
  @Type(() => Number)
  @IsInt()
  @IsOptional()
  year?: number;
}
