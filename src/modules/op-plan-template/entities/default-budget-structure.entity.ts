import { ApiProperty } from '@nestjs/swagger';
import { TemplateBudgetCategory } from '@modules/op-plan-template/types/template-budget.type';

/**
 * Response of `GET /op-plan-templates/budget/default-structure` — the
 * values-less default Budget blueprint (Revenue + Operating Expenditure + the
 * fixed Capital Expenditure) with fresh uids and contiguous `order` at every
 * level. The FE uses it to seed a newly-added Budget element.
 */
export class DefaultBudgetStructureEntity {
  @ApiProperty({
    type: [Object],
    description:
      'Default budget categories (Revenue, Operating Expenditure, Capital ' +
      'Expenditure) with their groups/fields. Values-less blueprint.',
  })
  categories: TemplateBudgetCategory[];
}
