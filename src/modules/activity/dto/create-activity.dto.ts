import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { EActivityType } from '@common/enums/activity-type.enum';

export class CreateActivityDto {
  @IsString()
  name: string;

  @IsEnum(EActivityType)
  type: EActivityType;

  @IsNumber()
  @IsOptional()
  responsibleDivisionId: number;

  @IsNumber()
  @IsOptional()
  responsibleDepartmentId: number;
}
