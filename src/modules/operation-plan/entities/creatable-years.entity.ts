import { ApiProperty } from '@nestjs/swagger';

/**
 * The years within the OP creation window that have a Published template — the
 * years for which the FE enables "Create Operational Plan" (AOP-6612 AC 2.3).
 */
export class CreatableYearsEntity {
  @ApiProperty({
    type: [Number],
    example: [2027, 2028],
    description:
      'Years within the OP creation window that have a Published template.',
  })
  years: number[];
}
