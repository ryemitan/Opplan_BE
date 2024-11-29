import { PaginationDto } from '@common/validation/common.dto';
import { IsOptional, IsString } from 'class-validator';

export class GetActivitiesFilterDto extends PaginationDto {
  @IsOptional()
  @IsString()
  search?: string;
}
