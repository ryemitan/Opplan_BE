import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsMongoId } from 'class-validator';

export class OpReviewDto {
  @ApiProperty({
    example: '507f1f77bcf86cd799439011',
    description: 'Operational plan document ID',
    required: true,
  })
  @IsNotEmpty()
  @IsMongoId()
  documentId: string;
}

export class ReviewFeedbackDto {
  @ApiProperty({
    example: 'Document needs some changes',
    description: 'Review feedback for document',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty()
  @IsString()
  feedback: string;
}
