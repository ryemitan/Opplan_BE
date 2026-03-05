import { IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResolveDuplicateRequestDto {
  @ApiProperty({
    example: '6523',
    description: 'Children id, with type STEP',
    required: true,
  })
  @IsNumber()
  stepId: string;
}
