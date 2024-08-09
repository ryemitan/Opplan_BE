import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class OpReviewDto {
  @ApiProperty({
    example: '507f1f77bcf86cd799439011',
    description: 'Operational plan document ID',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  documentId: string;
}

export class ReviewFeedbackDto {
  @ApiProperty({
    example: 'Document needs some changes',
    description: 'Review feedback for document',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  feedback: string;
}
