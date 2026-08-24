import { ApiProperty } from '@nestjs/swagger';

/**
 * AOP-6910 / AOP-7082 AC 4.a — pre-conversion check the FE runs when
 * "Upgrade to Division" or "Downgrade to Department" is clicked. Shared by BOTH
 * directions, so nothing here may name one of them: this class is the documented
 * `/docs` response for the department preflight AND the division preflight.
 *
 * A non-empty `missingYears` drives the "Missing Operational Plans" warning; on
 * proceed the FE re-calls the matching convert endpoint with
 * `acknowledgeMissingPlans: true`.
 */
export class ConversionPreflightEntity {
  @ApiProperty({
    example: true,
    description:
      'Whether the entity actually HAS its own OP plans (AC 4.a.ii). False in two cases, both of which skip the missing-years check and go straight to the confirmation dialog: the "Does this department/division have an OP plan?" toggle is off (it contributes to its parent), or the toggle is on but no plan has ever been created for it.',
  })
  hasOwnOpPlan: boolean;

  @ApiProperty({
    example: [2025, 2026],
    description:
      'Years between 2024 and the current year with no OP plan, counting plans held by archived conversion predecessors. Always empty when hasOwnOpPlan is false. Non-empty drives the "Missing Operational Plans" warning.',
    type: [Number],
  })
  missingYears: number[];
}
