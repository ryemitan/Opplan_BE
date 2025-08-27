import { EWorkEntityType } from '@common/enums/work-entity.enum';
import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsInt,
  ValidateNested,
  IsArray,
  IsNumber,
} from 'class-validator';
import { CreateWorkEntityDto } from './create-work-entity.dto';

export class UpdateWorkEntityDto {
  @IsString()
  @IsOptional()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  name?: string;

  @IsInt()
  @IsOptional()
  parentId?: number | null;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  removeChildrenIds?: number[];

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateWorkEntityDto)
  addChildren?: CreateWorkEntityDto[];

  @IsNumber()
  @IsOptional()
  responsibleDivisionId?: number;

  @IsNumber()
  @IsOptional()
  responsibleDepartmentId?: number;
}
