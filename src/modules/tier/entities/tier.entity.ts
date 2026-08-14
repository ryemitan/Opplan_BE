import { ApiProperty } from '@nestjs/swagger';
import { EOrganizationalLevel } from '@common/enums/organizational-level.enum';

/**
 * API read model for a managed Tier (AOP-1234). `organizationalLevels` is the
 * flattened set from the `tier_organizational_level` junction. The
 * `canEdit/canDelete/canRetire` flags are server-computed from the tier's
 * objective linkage + OP usage (see `TierService`).
 */
export class TierEntity {
  @ApiProperty()
  id: number;

  @ApiProperty()
  name: string;

  @ApiProperty({
    enum: EOrganizationalLevel,
    isArray: true,
    example: [
      EOrganizationalLevel.DIVISION,
      EOrganizationalLevel.STANDALONE_DEPARTMENT,
    ],
    description: 'Organizational levels this tier maps to.',
  })
  organizationalLevels: EOrganizationalLevel[];

  @ApiProperty()
  isRetired: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty({
    description:
      'Whether the tier can be edited — true only while it has no linked ' +
      'objectives and no OP-plan usage.',
  })
  canEdit: boolean;

  @ApiProperty({
    description:
      'Whether the tier can be deleted — true only while it has no linked ' +
      'objectives and no OP-plan usage.',
  })
  canDelete: boolean;

  @ApiProperty({
    description:
      'Whether the tier can be retired — true only when no linked objective ' +
      'is active and no current/future-year OP plan uses it.',
  })
  canRetire: boolean;
}

/** `GET /v1/tier` envelope: the page rows plus the total + tab counts. */
export class TierListEntity {
  @ApiProperty({ type: [TierEntity] })
  rows: TierEntity[];

  @ApiProperty({
    description: 'Total tiers matching the search + status filter.',
  })
  count: number;

  @ApiProperty({
    description: 'Active (non-retired) tiers matching the search filter.',
  })
  activeCount: number;

  @ApiProperty({
    description: 'Retired tiers matching the search filter.',
  })
  retiredCount: number;
}
