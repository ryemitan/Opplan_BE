import { EWorkEntityImportColumn } from '@common/enums/work-entity.enum';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

export class UploadWorkEntitiesViaCsvDto {
  @ApiPropertyOptional({
    example: 'Initiative 1',
    description: 'Initiative Name',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => String(value ?? '').trim())
  [EWorkEntityImportColumn.INITIATIVE]?: string;

  @ApiPropertyOptional({
    example: 'Programme 1',
    description: 'Programme Name',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => String(value ?? '').trim())
  [EWorkEntityImportColumn.PROGRAMME]?: string;

  @ApiPropertyOptional({
    example: 'Project 1',
    description: 'Linked Project Name',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => String(value ?? '').trim())
  [EWorkEntityImportColumn.PROJECT]?: string;

  @ApiPropertyOptional({
    example: 'Key Activity 1',
    description: 'Standalone or Linked Key Activity Name',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => String(value ?? '').trim())
  [EWorkEntityImportColumn.KEY_ACTIVITY]?: string;
}
