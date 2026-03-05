import { IsNotEmpty, IsOptional, MinLength, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaginationDto } from '@common/validation/common.dto';
import { Transform } from 'class-transformer';

export class GetUnitListDto extends PaginationDto {
  @ApiProperty({
    example: 'test',
    description: 'unit full name',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @MinLength(1)
  search?: string;

  @ApiProperty({
    example: 1,
    description: 'List of departments IDs',
    required: false,
  })
  @IsOptional()
  @IsArray()
  departments?: number[];

  @ApiProperty({
    example: [3, 1],
    description: 'List of division IDs',
    required: false,
  })
  @IsOptional()
  @IsArray()
  divisions?: number[];
}
