import { PaginationDto } from '@common/validation/common.dto';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { EActivityType } from '@common/enums/activity-type.enum';

export class GetActivitiesFilterDto extends PaginationDto {
  @IsOptional()
  @IsEnum(EActivityType)
  type?: EActivityType;

  @IsOptional()
  @IsString()
  search?: string;
}
