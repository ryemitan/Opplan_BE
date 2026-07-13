import { ApiProperty } from '@nestjs/swagger';

/**
 * Response of `GET /op-plan-templates/publish/available-years` — the years a
 * template may be published for (current + future, excluding years that already
 * have a published template; earliest is {@link FIRST_TEMPLATE_YEAR}).
 */
export class AvailableYearsEntity {
  @ApiProperty({ type: [Number], example: [2027, 2028, 2029] })
  years: number[];
}
