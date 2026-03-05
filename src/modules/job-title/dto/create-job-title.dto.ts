import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateJobTitleDto {
  @ApiProperty({
    example: 'CEO',
    description: 'short name',
    required: true,
  })
  @IsString()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  shortName: string;

  @ApiProperty({
    example: 'Chief Executive Officer',
    description: 'full name',
    required: true,
  })
  @IsString()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  fullName: string;
}
