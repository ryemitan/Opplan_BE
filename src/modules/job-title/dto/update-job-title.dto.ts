import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateJobTitleDto {
  @ApiProperty({
    example: 'CEO',
    description: 'short name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  shortName?: string;

  @ApiProperty({
    example: 'Chief Executive Officer',
    description: 'full name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  fullName?: string;
}
