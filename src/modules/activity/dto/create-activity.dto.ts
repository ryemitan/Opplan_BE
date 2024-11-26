import { IsEnum, IsNumber, IsString } from 'class-validator';
import { EActivityType } from '@common/enums/activity-type.enum';

export class CreateActivityDto {
  @IsString()
  name: string;

  @IsEnum(EActivityType)
  type: EActivityType;

  @IsNumber()
  responsibleDivisionId: number;

  @IsNumber()
  responsibleDepartmentId: number;
}
