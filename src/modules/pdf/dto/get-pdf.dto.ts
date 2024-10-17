import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class GetPdfDto {
  @ApiProperty({
    example: 'generate-op',
    description: 'PDF filename',
    required: true,
  })
  @IsString()
  filename: string;
}
