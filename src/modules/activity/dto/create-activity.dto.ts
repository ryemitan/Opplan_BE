import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { EActivityType } from '@common/enums/activity-type.enum';
import { Transform } from 'class-transformer';

export class CreateActivityDto {
  @IsString()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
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
