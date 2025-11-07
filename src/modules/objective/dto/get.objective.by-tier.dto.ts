import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  MinLength,
} from 'class-validator';
import { EObjectiveAssignmentEntityType } from '@common/enums/objective-enum';
import { IGetObjectiveByTier } from '@modules/objective/interfaces/manipulate-objective.interface';

export class GetObjectiveByTierDto
  extends PaginationDto
  implements IGetObjectiveByTier
{
  @ApiProperty({
    example: 1,
    description: 'department/division id',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  entityId?: number;

  @ApiProperty({
    example: EObjectiveAssignmentEntityType.DEPARTMENT,
    description: `Entity type (${Object.values(EObjectiveAssignmentEntityType).join()})`,
    required: false,
  })
  @IsOptional()
  @IsEnum(EObjectiveAssignmentEntityType)
  entityType?: EObjectiveAssignmentEntityType;

  @ApiProperty({
    example: 'The most important objective',
    description: 'Objective name',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  @MinLength(1)
  search?: string;
}
