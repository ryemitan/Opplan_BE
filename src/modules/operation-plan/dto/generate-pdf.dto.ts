import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class generatePdfDto {
  @ApiProperty({
    example: '<html lang="en"></html>',
    description: 'Operational plan HTML',
    required: true,
  })
  @IsString()
  htmlString: string;

  @ApiProperty({
    example: 'generate-op',
    description: 'PDF filename',
    required: true,
  })
  @IsString()
  filename: string;
}
