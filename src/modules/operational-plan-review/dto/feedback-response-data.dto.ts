import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class FeedbackResponseDataDto {
  @ApiProperty({
    example: 'Document needs some changes',
    description: 'Response for review feedback',
    required: false,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @IsString()
  response: string;
}
