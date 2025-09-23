import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString } from 'class-validator';

export class MarkAsCompleteDto {
  @ApiProperty({
    example: 1.5,
    description: 'Time spent on activity',
    required: true,
  })
  @IsNumber()
  timeSpent: number;

  @ApiProperty({
    example: 1500.5,
    description: 'Budget spent on activity',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  budgetSpent: number;

  @ApiProperty({
    example: 'Business activities',
    description: 'Description of the work complete',
    required: true,
  })
  @IsString()
  description: string;
}
