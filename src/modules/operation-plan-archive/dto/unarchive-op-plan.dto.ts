import { ApiProperty } from '@nestjs/swagger';

export class UnarchiveOpPlanResponseDto {
  @ApiProperty({ example: true })
  unarchived: boolean;

  @ApiProperty({ example: '66a1e8c74d373f766447957c' })
  operationPlanId: string;

  @ApiProperty({ example: '2026-04-21T12:00:00.000Z' })
  unarchivedAt: Date;
}
