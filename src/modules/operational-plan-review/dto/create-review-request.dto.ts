import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateReviewRequestDto {
  @ApiProperty({
    example: '507f1f77bcf86cd799439011',
    description: 'Operational plan document ID',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  documentId: string;
}
