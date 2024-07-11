import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({
    example: 'John',
    description: 'user first name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  @MaxLength(10)
  firstName: string;

  @ApiProperty({
    example: 'Wick',
    description: 'user lastname',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  @MaxLength(10)
  lastName: string;

  @ApiProperty({
    example: 'johnwick@example.com',
    description: 'user email',
    required: true,
  })
  @IsNotEmpty()
  @IsEmail()
  email: string;

  @ApiProperty({
    example: true,
    description: 'user status',
    required: true,
  })
  @IsNotEmpty()
  @IsBoolean()
  isActive: boolean;
}
