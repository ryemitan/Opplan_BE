import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { PaginationDto } from '@common/validation/common.dto';
import { IsUniqueArray } from '@common/validation/custom-validation-functions';

export class CreateClusterDto {
  @ApiProperty({
    example: 'test',
    description: 'short name',
    required: false,
  })
  @IsString()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  shortName: string;

  @ApiProperty({
    example: 'test',
    description: 'full name',
    required: false,
  })
  @IsString()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({
    example: 1,
    description: 'user ids array',
    required: false,
  })
  @IsOptional()
  @IsInt({ each: true })
  executive: number;

  @ApiProperty({
    example: [1, 2, 3],
    description: 'user ids array',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  personalAssistant: number[];

  @ApiProperty({
    example: [3],
    description: 'user ids array',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  specialAssistant: number[];

  @ApiProperty({
    example: [1],
    description: 'user ids array',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  delegatedAuthority: number[];

  @ApiProperty({
    example: [1],
    description: 'user ids array',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  officeManager: number[];

  @ApiProperty({
    example: true,
    description: 'Whether this cluster reports to another cluster',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  reportsToAnotherCluster?: boolean;

  @ApiProperty({
    example: 1,
    description: 'Parent cluster id (Presidential when null)',
    required: false,
  })
  @ValidateIf((o) => o.reportsToAnotherCluster === true)
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  reportingToClusterId?: number | null;
}

export class GetAllClustersDto extends PaginationDto {
  @ApiProperty({
    example: 'test',
    description: 'search text',
    required: false,
  })
  @IsOptional()
  @IsString()
  search: string;
}

export class UpdateClusterDto {
  @ApiProperty({
    example: 'test',
    description: 'short name',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsString()
  shortName: string;

  @ApiProperty({
    example: 'test',
    description: 'full name',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsString()
  fullName: string;

  @ApiProperty({
    example: 1,
    description: 'user id',
    required: false,
  })
  @IsOptional()
  @IsInt({ each: true })
  executive: number;

  @ApiProperty({
    example: [1, 2, 3],
    description: 'user ids array',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  personalAssistant: number[];

  @ApiProperty({
    example: [3],
    description: 'user ids array',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  specialAssistant: number[];

  @ApiProperty({
    example: [1],
    description: 'user ids array',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  delegatedAuthority: number[];

  @ApiProperty({
    example: [1],
    description: 'user ids array',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  @IsUniqueArray({ message: 'userIds must contain unique values' })
  officeManager: number[];

  @ApiProperty({
    example: true,
    description: 'Whether this cluster reports to another cluster',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsBoolean()
  reportsToAnotherCluster?: boolean;

  @ApiProperty({
    example: 1,
    description: 'Parent cluster id (Presidential when null)',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsInt()
  reportingToClusterId?: number | null;
}
