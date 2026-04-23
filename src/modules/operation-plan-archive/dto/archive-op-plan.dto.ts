import { ApiProperty } from '@nestjs/swagger';

export class ArchiveOpPlanResponseDto {
  @ApiProperty({ example: true })
  archived: boolean;

  @ApiProperty({ example: '66a1e8c74d373f766447957c' })
  operationPlanId: string;

  @ApiProperty({ example: '2026-01-01T00:00:00.000Z' })
  archivedAt: Date;
}
