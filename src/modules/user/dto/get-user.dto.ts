import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  MinLength,
  ValidateIf,
  IsArray,
} from 'class-validator';
import { EResponsibleEntityType } from '@common/enums/activity-type.enum';
import { ERole } from '@modules/user-role/enums/role.enum';

export class GetUserDto extends PaginationDto {
  @ApiProperty({
    example: 'test',
    description: 'user first or last name',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  @MinLength(1)
  search?: string;

  @ApiProperty({
    example: true,
    description: 'If true, search only by first and last name',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return undefined;
  })
  @IsBoolean()
  searchByNameOnly?: boolean;

  @ApiProperty({
    example: false,
    description: 'define type of users to select',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return undefined;
  })
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({
    example: EResponsibleEntityType.DEPARTMENT,
    description: `Entity type (${Object.values(EResponsibleEntityType).join()})`,
    required: false,
  })
  @IsOptional()
  @IsEnum(EResponsibleEntityType)
  sortEntityType?: EResponsibleEntityType;

  @ApiProperty({
    example: 1,
    description: 'Sort entity ID',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @ValidateIf((o) => o.sortEntityType !== undefined)
  sortEntityId?: number;

  @ApiProperty({
    example: [ERole.HEAD_OF_DEPARTMENT_OR_MANAGEMENT_UNIT],
    description: 'User roles',
    required: false,
  })
  @IsOptional()
  @IsArray()
  roles?: ERole[];

  @ApiProperty({
    example: [1],
    description: 'Job Title IDs',
    required: false,
  })
  @IsOptional()
  @IsArray()
  job_titles?: number[];

  @ApiProperty({
    example: '6650f8c2b1a4e9d2f3a4b5c6',
    description:
      'When provided, only users who have view access to the OP plan with this ID are returned. Useful for the @-mention dropdown when commenting on an OP plan.',
    required: false,
  })
  @IsOptional()
  @IsMongoId()
  opPlanId?: string;

  @ApiProperty({
    example: true,
    description:
      'If true, the result is sorted alphabetically by "First Name + Last Name". Default sort behavior is preserved when omitted/false to keep existing call sites unchanged.',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return undefined;
  })
  @IsBoolean()
  sortByFullName?: boolean;
}
