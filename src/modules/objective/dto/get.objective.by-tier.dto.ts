import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, MinLength } from 'class-validator';

export class GetObjectiveByTierDto extends PaginationDto {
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
}
