import { ApiProperty } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { GetAllClustersDto } from '@modules/cluster/dto/cluster.dto';

export class CreateDivisionDto {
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
    description: 'cluster id',
    required: false,
  })
  @IsNotEmpty()
  @IsInt()
  clusterId: number;

  @ApiProperty({
    example: 1,
    description: 'Managing director id',
    required: false,
  })
  @IsOptional()
  @IsInt()
  managingDirectorId: number;

  @ApiProperty({
    example: [1, 2, 3],
    description: 'user ids array',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  personalAssistant: number[];

  @ApiProperty({
    example: true,
    description: 'Can has an OP Plan',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  canHasAnOpPlan: boolean;

  @ApiProperty({
    example: [1],
    description: 'user ids array',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  officeManager: number[];

  @ApiProperty({
    example: [1, 2, 5],
    description:
      'Work-Program IDs linked to this division (2024–2026 only — for 2027 ' +
      'onwards, this is managed within the OP Plan template).',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  workProgramIds?: number[];
}

export class GetAllDivisionsDto extends GetAllClustersDto {
  @ApiProperty({
    example: 5,
    description: 'tier id',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  tierId?: number;

  @ApiProperty({
    example: [1, 2],
    description: 'List of cluster IDs',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map(Number) : [Number(value)],
  )
  @IsInt({ each: true })
  @IsArray()
  clusters?: number[];

  @ApiProperty({
    example: true,
    description: 'Can have an OP Plan',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  canHasAnOpPlan?: boolean;

  @ApiProperty({
    example: true,
    description:
      'AOP-4875: include archived (converted) divisions in the list; hidden by default',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  includeArchived?: boolean;
}

export class UpdateDivisionDto {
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
    description: 'cluster id',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsInt()
  clusterId: number;

  @ApiProperty({
    example: 1,
    description: 'Managing director id',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsInt()
  managingDirectorId: number;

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
  personalAssistant: number[];

  @ApiProperty({
    example: true,
    description: 'Can has an OP Plan ?',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsBoolean()
  canHasAnOpPlan: boolean;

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
  officeManager: number[];

  @ApiProperty({
    example: [1, 2, 5],
    description:
      'Work-Program IDs linked to this division (2024–2026 only — for 2027 ' +
      'onwards, this is managed within the OP Plan template).',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  workProgramIds?: number[];
}
