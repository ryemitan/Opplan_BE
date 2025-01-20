import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class FeedbackResponseDataDto {
  @ApiProperty({
    example: 'Document needs some changes',
    description: 'Response for review feedback',
    required: false,
  })
  @IsString()
  response: string;
}
