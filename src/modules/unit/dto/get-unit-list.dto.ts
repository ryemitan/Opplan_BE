import { IsNotEmpty, IsOptional, MinLength } from 'class-validator';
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
  @Transform(({ value }) => value.toLowerCase())
  @MinLength(1)
  search?: string;
}
