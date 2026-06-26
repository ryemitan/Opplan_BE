import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateOpPlanTemplateDto {
  @ApiProperty({
    example: 'Standard Division Template',
    description: 'Template name. Plain text, required, must be unique.',
  })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  name: string;
}
