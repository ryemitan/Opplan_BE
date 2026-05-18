import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsTimeZone } from 'class-validator';

export class AuditLogTimeZoneHeaderDto {
  @ApiPropertyOptional({
    name: 'x-time-zone',
    example: 'America/New_York',
    description: 'IANA timezone for date formatting in exports',
  })
  @IsTimeZone()
  @IsOptional()
  'x-time-zone'?: string;
}
