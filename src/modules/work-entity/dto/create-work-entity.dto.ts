import { EWorkEntityTypeId } from '@common/enums/work-entity.enum';
import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsInt,
  ValidateNested,
  IsMongoId,
} from 'class-validator';

export class CreateWorkEntityDto {
  @IsString()
  @IsOptional()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  name?: string;

  @IsInt()
  @IsOptional()
  typeId?: EWorkEntityTypeId;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateWorkEntityDto)
  children?: CreateWorkEntityDto[];

  @IsInt()
  @IsOptional()
  parentId?: number | null;

  @IsInt()
  @IsOptional()
  existingId?: number;

  @IsNumber()
  @IsOptional()
  responsibleDivisionId?: number;

  @IsNumber()
  @IsOptional()
  responsibleDepartmentId?: number;

  @IsOptional()
  @IsNotEmpty()
  @IsMongoId()
  operationPlanId?: string;
}
