import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsString } from 'class-validator';

export class getCrrHierarchyTreeDto {
  @ApiPropertyOptional({
    example: true,
    description:
      'Whether to include deleted versions of subcategory in the response',
    required: false,
  })
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeDeleted?: boolean;
}

export class downloadCrrGlSubheadVersionDto {
  @ApiPropertyOptional({
    example: 'csv',
    description: 'The file type to download',
    required: false,
  })
  @IsString()
  fileType?: string;
}
