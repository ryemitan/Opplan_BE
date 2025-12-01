import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';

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
