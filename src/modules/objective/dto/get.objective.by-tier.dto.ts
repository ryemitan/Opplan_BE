import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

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
}
