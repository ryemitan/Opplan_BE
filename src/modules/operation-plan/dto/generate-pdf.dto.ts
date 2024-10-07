import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsString } from 'class-validator';
import { Transform } from 'class-transformer';

export class GeneratePdfDto {
  @ApiProperty({
    example: '507f1f77bcf86cd799439011',
    description: 'Operational plan ID',
    required: true,
  })
  @IsString()
  documentId: string;

  @ApiProperty({
    example: 'generate-op',
    description: 'PDF filename',
    required: true,
  })
  @IsString()
  filename: string;

  @ApiProperty({
    example: true,
    description: 'Flag to indicate previous version of document',
    required: true,
  })
  @IsBoolean()
  @Transform(({ value }) => value === 'true')
  isPreviousVersion: boolean;
}
