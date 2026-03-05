import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

export class GetOpQueryParamsDto {
  @ApiProperty({
    example: true,
    description: 'Flag to show return copy or original document',
    required: true,
  })
  @Transform(({ value }) => value === 'true')
  @IsOptional()
  @IsBoolean()
  isCopy: boolean;
}
