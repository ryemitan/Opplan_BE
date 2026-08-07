import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, MinLength } from 'class-validator';

export class GetMeasureListDto extends PaginationDto {
  @ApiProperty({
    example: 'revenue',
    description:
      'Search measures by name or target type. Case-insensitive partial match; minimum 2 characters.',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(2)
  search?: string;
}
