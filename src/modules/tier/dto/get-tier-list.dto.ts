import { PaginationDto } from '@common/validation/common.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, MinLength } from 'class-validator';
import { ETierStatus } from '@modules/tier/enums/tier-status.enum';

export class GetTierListDto extends PaginationDto {
  @ApiProperty({
    example: 'Function Reporting to L1 Function',
    description:
      'Case- and punctuation-insensitive search matching the tier name or the ' +
      'organizational-layer label exactly as the UI renders it — one of ' +
      '"Executive/Enterprise Level (L0)", "Function Reporting to Executive (L1)", ' +
      '"Function Reporting to L1 Function", "Individual Contributor". Partial ' +
      'terms work ("reporting to l1"), and so does the raw enum value.',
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
