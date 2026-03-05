import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

export class GetYearsForFilterQueryDto {
  @ApiProperty({
    example: true,
    description:
      'Flag to show all possible years for operation plan, for dashboard filter',
    required: false,
  })
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @IsBoolean()
  all: boolean;
}
