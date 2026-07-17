import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { FIRST_TEMPLATE_YEAR } from '@modules/op-plan-template/op-plan-template.constants';

/**
 * Body for `POST /op-plan-templates/:id/publish/validate` — a dry-run of the
 * publish gate. `year` is **optional**: omit it to validate template readiness
 * before showing the year-selection dialog; include it to *also* pre-check that
 * the chosen year is still available. Nothing is committed either way. When
 * present, the year must be a template-era year (>= 2027), same as publish.
 */
export class ValidateOpPlanTemplatePublishDto {
  @ApiPropertyOptional({
    description:
      'Optional planning year to also pre-check for availability. When ' +
      'omitted, only template readiness (title format, mandatory elements, ' +
      'required config) is validated.',
  })
  @IsOptional()
  @IsInt()
  @Min(FIRST_TEMPLATE_YEAR)
  year?: number;
}
