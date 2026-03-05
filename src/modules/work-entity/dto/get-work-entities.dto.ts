import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsInt,
  IsString,
  IsNotEmpty,
  IsMongoId,
} from 'class-validator';

const toOptionalNumber = ({ value }: { value: any }) =>
  value === undefined || value === '' ? undefined : Number(value);

export class GetByTypeDto extends PaginationDto {
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (value === undefined) return undefined;
    const v = String(value).toLowerCase();
    return v === 'true';
  })
  noParent?: boolean;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  parentId?: number;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  responsibleDivisionId?: number;

  @IsOptional()
  @Transform(toOptionalNumber)
  @IsInt()
  responsibleDepartmentId?: number;

  @ApiProperty({
    example: 'test',
    description: 'search text',
    required: false,
  })
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsNotEmpty()
  @IsMongoId()
  operationPlanId?: string;
}
