import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { EActivityType } from '@common/enums/activity-type.enum';
import { EActivityResponsibleType } from '@modules/activity/enums/activity-responsible-type.enum';
import { Type } from 'class-transformer';

export class CreateActivityDto {
  @IsString()
  name: string;

  @IsEnum(EActivityType)
  type: EActivityType;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SetActivitiResponsibleDto)
  responsibleList: SetActivitiResponsibleDto[];

  @IsOptional()
  @IsInt()
  parentId?: number;
}

export class SetActivitiResponsibleDto {
  @IsEnum(EActivityResponsibleType)
  type: EActivityResponsibleType;

  @IsInt()
  id: number;
}
