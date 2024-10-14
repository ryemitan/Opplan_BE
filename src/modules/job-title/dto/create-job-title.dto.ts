import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class CreateJobTitleDto {
  @ApiProperty({
    example: 'CEO',
    description: 'short name',
    required: true,
  })
  @IsString()
  shortName: string;

  @ApiProperty({
    example: 'Chief Executive Officer',
    description: 'full name',
    required: true,
  })
  @IsString()
  fullName: string;
}
