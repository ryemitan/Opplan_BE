import { ApiProperty } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { GetAllClustersDto } from '@modules/cluster/dto/cluster.dto';
import { EDepartmentType } from '@common/enums/department';
import { EDepartmentArchiveFilter } from '@modules/department/enums/department-archive-filter.enum';

export class CreateDepartmentDto {
  @ApiProperty({
    example: EDepartmentType.MANAGEMENT_UNIT,
    description: 'short name',
    required: false,
  })
  @IsOptional()
  @IsEnum(EDepartmentType)
  type: EDepartmentType;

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
  @IsOptional()
  @IsInt()
  clusterId: number;

  @ApiProperty({
    example: 1,
    description: 'division id',
    required: false,
  })
  @IsOptional()
  @IsInt()
  divisionId: number;

  @ApiProperty({
    example: 1,
    description: 'Head of Department/Management Unit id',
    required: false,
  })
  @IsOptional()
  @IsInt()
  headOfDepartmentOrManagementUnitId: number;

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
      'Work-Program IDs linked to this department (2024–2026 only — for 2027 ' +
      'onwards, this is managed within the OP Plan template).',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  workProgramIds?: number[];
}

export class GetAllDepartmentsDto extends GetAllClustersDto {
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
  @IsArray()
  clusters?: number[];

  @ApiProperty({
    example: [3, 1],
    description: 'List of division IDs',
    required: false,
  })
  @IsOptional()
  @IsArray()
  divisions?: number[];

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
    enum: EDepartmentArchiveFilter,
    example: EDepartmentArchiveFilter.ALL,
    description:
      'AOP-6910: archive filter. ALL (default) returns active + archived departments, ACTIVE only live ones, ARCHIVED only converted ones. Replaces the removed `includeArchived` flag.',
    required: false,
    default: EDepartmentArchiveFilter.ALL,
  })
  @IsOptional()
  @IsEnum(EDepartmentArchiveFilter)
  archiveStatus?: EDepartmentArchiveFilter = EDepartmentArchiveFilter.ALL;
}

export class UpdateDepartmentDto {
  @ApiProperty({
    example: EDepartmentType.MANAGEMENT_UNIT,
    description: 'short name',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsEnum(EDepartmentType)
  type: EDepartmentType;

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
    description: 'division id',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsInt()
  divisionId: number;

  @ApiProperty({
    example: 1,
    description: 'Head of Department/Management Unit id',
    required: false,
  })
  @ValidateIf((_object, value) => value !== null)
  @IsOptional()
  @IsInt()
  headOfDepartmentOrManagementUnitId: number;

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
    description: 'Can has an OP Plan',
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
    example: [
      {
        objectiveId: 211,
        parentIds: [120, 121],
      },
    ],
    description: 'List of objectives with their parent IDs',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ObjectiveParentMapDto)
  objectivesMap?: ObjectiveParentMapDto[];

  @ApiProperty({
    example: [1, 2, 5],
    description:
      'Work-Program IDs linked to this department (2024–2026 only — for 2027 ' +
      'onwards, this is managed within the OP Plan template).',
    required: false,
  })
  @IsArray()
  @IsOptional()
  @Type(() => Number)
  @IsInt({ each: true })
  workProgramIds?: number[];
}

export class ObjectiveParentMapDto {
  @ApiProperty({
    example: 211,
    description: 'Objective ID',
    required: true,
  })
  @IsInt()
  objectiveId: number;

  @ApiProperty({
    example: [120, 121],
    description: 'List of parent objective IDs',
    required: true,
  })
  @IsArray()
  @IsInt({ each: true })
  parentIds: number[];
}
