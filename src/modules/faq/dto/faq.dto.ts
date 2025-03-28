import { IsString, IsNotEmpty, IsBoolean, IsOptional, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateFAQDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({ required: false, default: true })
  @IsBoolean()
  @IsOptional()
  isShown?: boolean;

  @ApiProperty({ required: true, default: true })
  @IsNumber()
  @IsNotEmpty()
  position: number;
}

export class UpdateFAQDto {
  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ required: false })
  @IsBoolean()
  @IsOptional()
  isShown?: boolean;

  @ApiProperty({ required: false })
  @IsNumber()
  @IsOptional()
  position?: number;
} 