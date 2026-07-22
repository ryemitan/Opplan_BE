import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, MinLength } from 'class-validator';

export class GetOpPlanTemplateListDto extends PaginationDto {
  @ApiProperty({
    example: 'Standard',
    description: 'Case-insensitive search by template name',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  search?: string;
}
