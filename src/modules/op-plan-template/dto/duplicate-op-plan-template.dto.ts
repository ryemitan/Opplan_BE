import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class DuplicateOpPlanTemplateDto {
  @ApiProperty({
    example: 'Copy of Standard Division Template',
    description:
      'Name for the duplicated template. Plain text, required, must be unique.',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  name: string;
}
