import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ManipulateMeasureDto {
  @ApiProperty({
    example: 'test',
    description: 'measure name',
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  measureName: string;

  @ApiProperty({
    example: 1,
    description: 'target type id',
    required: true,
  })
  @IsInt()
  @IsNotEmpty()
  targetTypeId: number;

  @ApiProperty({
    example: 'test',
    description: 'measure description',
    required: true,
  })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description: string;
}
