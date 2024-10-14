import { ERole } from '@modules/user-role/enums/role.enum';
import { EUserAssignment } from '@modules/user/enums/user-assignment.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateUserDto {
  @ApiProperty({
    example: 'John',
    description: 'user first name',
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  firstName?: string;

  @ApiProperty({
    example: 'Wick',
    description: 'user lastname',
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  lastName?: string;

  @ApiProperty({
    example: 'johnwick@example.com',
    description: 'user email',
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  @IsEmail()
  email?: string;

  @ApiProperty({
    example: 'b391cb9f-7cf1-4761-a185-7eb205f1b1f2',
    description: 'employee ID',
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @MaxLength(15)
  employeeId?: string;

  @ApiProperty({
    example: EUserAssignment.DEPARTMENT,
    description: 'user assignment',
    enum: EUserAssignment,
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsEnum(EUserAssignment)
  assignment?: EUserAssignment;

  @ApiProperty({
    example: 1,
    description:
      'user assignment ID (cluster ID or department ID or division ID)',
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsNumber()
  assignmentId: number;

  @ApiProperty({
    example: [ERole.PLATFORM_ADMINISTRATOR],
    description: 'user role',
    isArray: true,
    enum: ERole,
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsEnum(ERole, { each: true })
  roles: ERole[];

  @ApiProperty({
    example: 1,
    description: 'user job title ID',
    required: true,
  })
  @IsOptional()
  @IsNotEmpty()
  @IsNumber()
  jobTitleId: number;
}
