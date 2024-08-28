import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class generatePdfDto {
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
}
