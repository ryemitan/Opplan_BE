import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateJobTitleDto {
  @ApiProperty({
    example: 'CEO',
    description: 'short name',
    required: true,
  })
  @IsOptional()
  @IsString()
  shortName?: string;

  @ApiProperty({
    example: 'Chief Executive Officer',
    description: 'full name',
    required: true,
  })
  @IsOptional()
  @IsString()
  fullName?: string;
}
