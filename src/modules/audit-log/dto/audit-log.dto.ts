import { ApiProperty } from '@nestjs/swagger';
import { EAuditAction } from '@modules/audit-log/enums/audit-action.enum';
import { EAuditEntity } from '@modules/audit-log/enums/audit-entity.enum';
import {
  IAuditLogChange,
  IAuditLogMetadata,
} from '@modules/audit-log/interfaces/seq.interface';

export class AuditLogActorDto {
  @ApiProperty({ example: 42 })
  id: number;

  @ApiProperty({ example: 'John Doe' })
  fullName: string;

  @ApiProperty({ example: 'john.doe@afreximbank.com', required: false })
  email?: string;

  @ApiProperty({
    example: 'Platform Administrator',
    required: false,
    description: 'Comma-separated role labels',
  })
  role?: string;

  @ApiProperty({
    example: 'BA - Dep1',
    required: false,
    description:
      'Job title and main assignment short name (same format as GET /user/me)',
  })
  designation?: string;
}

export class AuditLogListItemDto {
  @ApiProperty({ example: 'event-66a1e8c74d373f766447957c' })
  id: string;

  @ApiProperty({ type: AuditLogActorDto })
  actor: AuditLogActorDto;

  @ApiProperty({ enum: EAuditAction, example: EAuditAction.UPDATE })
  actionType: EAuditAction;

  @ApiProperty({ example: '2026-05-11T12:00:00.000Z' })
  dateTime: string;

  @ApiProperty({
    example: 'objective tier 1',
    description:
      'Affected area slug (enum value, or objective tier slug when applicable)',
  })
  affectedArea: string;

  @ApiProperty({
    example: 'Operations',
    description:
      'Summary — current name/title of the affected entity (previous values searchable via text search)',
  })
  summary: string;
}

export class AuditLogChangeDto implements IAuditLogChange {
  @ApiProperty({ example: 'fullName' })
  field: string;

  @ApiProperty({ example: 'Old Name' })
  oldValue: unknown;

  @ApiProperty({ example: 'New Name' })
  newValue: unknown;
}

export class AuditLogDetailsDto extends AuditLogListItemDto {
  @ApiProperty({
    description:
      'Action-type-specific structured detail payload (per PDF spec). ' +
      'For CREATE / DELETE it contains the entity snapshot; for UPDATE the changes[] array is also populated.',
    additionalProperties: true,
  })
  details: Record<string, unknown>;

  @ApiProperty({ type: [AuditLogChangeDto], required: false })
  changes?: AuditLogChangeDto[];

  @ApiProperty({ required: false })
  metadata?: IAuditLogMetadata;
}
