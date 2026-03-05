import {
  IsString,
  IsNotEmpty,
  IsBoolean,
  IsOptional,
  IsNumber,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateFAQDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300, { message: 'Question must not exceed 300 characters' })
  title: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(900, { message: 'Answer must not exceed 900 characters' })
  description: string;

  @ApiProperty({ required: false, default: true })
  @IsBoolean()
  @IsOptional()
  isShown?: boolean;
}

export class UpdateFAQDto {
  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  @MaxLength(300, { message: 'Question must not exceed 300 characters' })
  title?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  @MaxLength(900, { message: 'Answer must not exceed 900 characters' })
  description?: string;

  @ApiProperty({ required: false })
  @IsBoolean()
  @IsOptional()
  isShown?: boolean;
}
