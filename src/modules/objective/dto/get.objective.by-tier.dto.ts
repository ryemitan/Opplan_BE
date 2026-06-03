import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  MinLength,
} from 'class-validator';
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
    example: 'The most important objective',
    description: 'Objective name',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => value.toLowerCase())
  @MinLength(1)
  search?: string;

  @ApiProperty({
    example: true,
    description:
      'When true, exclude retired objectives. When false, include them. When omitted, defaults vary by query path.',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (value === undefined) return undefined;
    const v = String(value).toLowerCase();
    return v === 'true';
  })
  excludeRetired?: boolean;
}
