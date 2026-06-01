import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

/**
 * Seq event IDs are non-numeric strings (e.g. `event-1234-abcd`),
 * so we can't reuse IdDtoPG which coerces to Number.
 */
export class AuditLogIdDto {
  @ApiProperty({
    example: 'event-66a1e8c74d373f766447957c',
    description: 'Seq audit log event id',
  })
  @IsString()
  @IsNotEmpty()
  readonly id: string;
}
