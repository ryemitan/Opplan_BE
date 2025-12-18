import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsString } from 'class-validator';
import { ECrrSupportedFileTypes } from '../constants/crr-supported-file-types.enum';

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

export class DownloadCrrGlSubheadTemplateDto {
  @ApiPropertyOptional({
    example: 'csv',
    description: 'The file type to download',
    required: false,
  })
  @Transform(({ value }) =>
    String(value ?? ECrrSupportedFileTypes.CSV).toLowerCase(),
  )
  @IsEnum(ECrrSupportedFileTypes)
  fileType?: ECrrSupportedFileTypes = ECrrSupportedFileTypes.CSV;
}

export class DownloadCrrGlSubheadVersionDto extends DownloadCrrGlSubheadTemplateDto {}
