import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsInt, IsString } from 'class-validator';

export class GetAllWorkEntitiesDto extends PaginationDto {
  @ApiPropertyOptional({
    description: `
Controls how standalone (orphaned) key activities are handled:
- true → return only standalone key activities
- false → return all objects but exclude standalone key activities
- not provided → return all objects including standalone key activities
    `,
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value === 'true' || value === true || value === '1' || value === 1;
  })
  showStandaloneKeyActivities?: boolean;
}
