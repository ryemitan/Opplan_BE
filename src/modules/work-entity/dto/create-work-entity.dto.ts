import { EWorkEntityType } from '@common/enums/work-entity.enum';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsInt,
  ValidateNested,
} from 'class-validator';

export class CreateWorkEntityDto {
  @IsString()
  @Transform(({ value }) => value.trim())
  @IsNotEmpty()
  name: string;

  @IsInt()
  typeId: 1 | 2 | 3 | 4;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateWorkEntityDto)
  children?: CreateWorkEntityDto[];

  @IsInt()
  @IsOptional()
  parentId?: number | null;

  //
  // old stuff
  // @IsNumber()
  // @IsOptional()
  // responsibleDivisionId: number;

  // @IsNumber()
  // @IsOptional()
  // responsibleDepartmentId: number;
}
