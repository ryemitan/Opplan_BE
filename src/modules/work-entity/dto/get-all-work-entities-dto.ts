import { PaginationDto } from '@common/validation/common.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsOptional,
  IsArray,
  IsInt,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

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

  @ApiPropertyOptional({
    description: 'Filter by responsible department ID',
    example: [123],
  })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  responsibleDepartments?: number[];

  @ApiPropertyOptional({
    description: 'Filter by responsible division ID',
    example: [45],
  })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  responsibleDivisions?: number[];

  @ApiPropertyOptional({
    description: 'Fuzzy match on work entity name',
    example: 'operatins plan',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'string') return value;
    const t = value.trim();
    return t === '' ? undefined : t;
  })
  @IsString()
  @MaxLength(500)
  search?: string;

  @ApiPropertyOptional({
    description:
      'Page search for the OP Plan Elements list: regular case-insensitive partial (substring) match on name, type (Initiative/Programme/Project/Key Activity), or responsible short name. Minimum 2 characters. Not fuzzy — distinct from `search`.',
    example: 'initiative',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'string') return value;
    const t = value.trim();
    return t === '' ? undefined : t;
  })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  pageSearch?: string;
}
