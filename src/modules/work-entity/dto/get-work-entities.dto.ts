import { PaginationDto } from '@common/validation/common.dto';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class GetByTypeDto extends PaginationDto {
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (value === undefined) return undefined;
    const v = String(value).toLowerCase();
    return v === 'true';
  })
  noParent?: boolean;
}
