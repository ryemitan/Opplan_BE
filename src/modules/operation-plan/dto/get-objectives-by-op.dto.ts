import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class GetObjectivesByOpDto extends PaginationDto {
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
    example: 5,
    description: 'tier id',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  tierId?: number;

  @ApiProperty({
    example: 'true',
    description: 'true/false',
    required: false,
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' || value === 'false' ? value === 'true' : value,
  )
  @IsBoolean()
  showMainTierObjectives?: boolean;
}
