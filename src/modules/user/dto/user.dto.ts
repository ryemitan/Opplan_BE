import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUUID,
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
  @Transform(({ value }) => value.toLowerCase())
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'b391cb9f-7cf1-4761-a185-7eb205f1b1f2',
    description: 'employee ID',
    required: true,
  })
  @IsNotEmpty()
  @IsUUID()
  employeeId: string;

  @ApiProperty({
    example: EUserAssignment.DEPARTMENT,
    description: 'user assignment',
    enum: EUserAssignment,
    required: true,
  })
  @IsNotEmpty()
  @IsEnum(EUserAssignment)
  assignment: EUserAssignment;

  @ApiProperty({
    example: [ERole.SYSTEM_ADMINISTRATOR],
    description: 'user role',
    isArray: true,
    enum: ERole,
    required: true,
  })
  @IsNotEmpty()
  @IsEnum(ERole, { each: true })
  roles: ERole[];
}
