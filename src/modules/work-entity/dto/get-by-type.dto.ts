import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

export class GetByTypeFilterDto {
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => {
    if (value === undefined) return undefined;
    const v = String(value).toLowerCase();
    return v === 'true';
  })
  noParent?: boolean;
}
