import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';
import { FIRST_TEMPLATE_YEAR } from '@modules/op-plan-template/op-plan-template.constants';

/**
 * Body for `POST /op-plan-templates/:id/publish`. The chosen planning year the
 * template is published for. Must be a template-era year (>= 2027); full
 * availability (not already published, within the offered window) is enforced
 * in the service against {@link OpPlanTemplateService.getAvailableYears}.
 */
export class PublishOpPlanTemplateDto {
  @ApiProperty({ description: 'Planning year to publish the template for.' })
  @IsInt()
  @Min(FIRST_TEMPLATE_YEAR)
  year: number;
}
