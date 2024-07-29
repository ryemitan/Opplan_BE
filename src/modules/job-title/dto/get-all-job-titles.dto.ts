import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class GetAllJobTitlesDto extends PaginationDto {
  @ApiProperty({
    example: 'test',
    description: 'search text',
    required: false,
  })
  @IsOptional()
  @IsString()
  search: string;
}
