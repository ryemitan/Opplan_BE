import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { EPdfType } from '@modules/pdf/enums/pdf-type.enum';
import { Transform } from 'class-transformer';

export class GeneratePdfDto {
  @ApiProperty({
    example: '507f1f77bcf86cd799439011',
    description: 'Operational plan ID',
    required: false,
  })
  @IsString()
  @IsOptional()
  documentId: string;

  @ApiProperty({
    example: 'generate-op',
    description: 'PDF filename',
    required: true,
  })
  @IsString()
  filename: string;

  @ApiProperty({
    example: EPdfType.OPERATIONAL_PLAN,
    description: 'Type of PDF to generate',
    required: true,
  })
  @IsEnum(EPdfType)
  type: EPdfType;

  @ApiProperty({
    example: true,
    description: 'Flag to show return copy or original document',
    required: true,
  })
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @IsBoolean()
  isCopy: boolean;

  @ApiProperty({
    example: 'global_filter',
    description: 'Filter for dashboard PDF',
    required: false,
  })
  @IsString()
  @IsOptional()
  global_filters?: string;

  @ApiProperty({
    example: 'local_filter',
    description: 'Filter for dashboard PDF',
    required: false,
  })
  @IsString()
  @IsOptional()
  local_filters?: string;
}
