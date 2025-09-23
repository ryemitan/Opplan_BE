import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class GenerateImageDto {
  @ApiProperty({
    example: 'global_filter',
    description: 'Filter for dashboard PDF',
    required: false,
  })
  @IsString()
  global_filters: string;

  @ApiProperty({
    example: 'local_filter',
    description: 'Filter for dashboard PDF',
    required: false,
  })
  @IsString()
  local_filters: string;

  @ApiProperty({
    example: 'filename',
    description: 'Name of the file',
    required: false,
  })
  @IsString()
  filename: string;
}
