import { EUserRoleCsv } from '@modules/user-role/enums/role.enum';
import { EUserAssignmentForCSVUpload } from '@modules/user/enums/user-assignment.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UploadUserFromCsvDto {
  @ApiProperty({
    example: 'b391cb9f',
    description: 'employee ID',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  @MaxLength(15)
  'Employee ID': string;

  @ApiProperty({
    example: 'John',
    description: 'user first name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  'First Name': string;

  @ApiProperty({
    example: 'Wick',
    description: 'user lastname',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  'Last Name': string;

  @ApiProperty({
    example: 'johnwick@example.com',
    description: 'user email',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase().trim())
  @IsEmail()
  Email: string;

  @ApiProperty({
    example: 'Test',
    description: 'Job title full name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  'Job Title': string;

  @ApiProperty({
    example: EUserAssignmentForCSVUpload.DEPARTMENT,
    description: `User assignment: ${Object.values(EUserAssignmentForCSVUpload).join(' ,')}`,
    enum: EUserAssignmentForCSVUpload,
    required: true,
  })
  @IsNotEmpty()
  @IsEnum(EUserAssignmentForCSVUpload)
  Assignment: EUserAssignmentForCSVUpload;

  @ApiProperty({
    example: 'Test',
    description:
      'Department/Division/Cluster/Subsidiary depending on the Assignment value',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  'Short Name': string;

  @ApiProperty({
    example: EUserRoleCsv.PLATFORM_ADMINISTRATOR,
    description: `User role: ${Object.values(EUserRoleCsv).join(' ,')}`,
    enum: EUserRoleCsv,
    required: false,
  })
  @IsOptional()
  @IsEnum(EUserRoleCsv)
  Role?: EUserRoleCsv;
}
