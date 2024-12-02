import { PaginationDto } from '@common/validation/common.dto';
import { EActivityType } from '@common/enums/activity-type.enum';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class GetProgrammesInitiativesFilterDto extends PaginationDto {
  @IsOptional()
  @IsEnum(EActivityType)
  type?: EActivityType;

  @IsOptional()
  @IsString()
  search?: string;
}
