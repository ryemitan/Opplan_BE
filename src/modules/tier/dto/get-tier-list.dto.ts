import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, MinLength } from 'class-validator';
import { ETierStatus } from '@modules/tier/enums/tier-status.enum';

export class GetTierListDto extends PaginationDto {
  @ApiProperty({
    example: 'Tier 2',
    description:
      'Case-insensitive search matching the tier name or an organizational ' +
      'level label (e.g. "division", "standalone department").',
    required: false,
  })
  @IsOptional()
  @IsNotEmpty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  search?: string;

  @ApiProperty({
    enum: ETierStatus,
    description:
      'Tab filter. Omit to return both active and retired tiers; the tab ' +
      'counts are always returned regardless of this filter.',
    required: false,
  })
  @IsOptional()
  @IsEnum(ETierStatus)
  status?: ETierStatus;
}
