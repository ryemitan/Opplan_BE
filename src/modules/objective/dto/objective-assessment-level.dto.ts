import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt } from 'class-validator';

export class ObjectiveAssessmentLevelDto {
  @ApiProperty({
    type: 'number',
    description:
      'Objective tier id. Any managed tier (AOP-6922), not just the legacy 5/6/7 — resolved against the tier set at the service layer.',
    example: 5,
  })
  @Type(() => Number)
  @IsInt()
  tierId: number;
}
