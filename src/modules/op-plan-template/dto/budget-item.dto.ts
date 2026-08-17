import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';
import { ETemplateItemType } from '@modules/op-plan-template/enums/template-item-type.enum';

/**
 * The category types accepted on a template budget. Categories are dynamic
 * (Revenue/Expenditure, many of each) plus one fixed Capital Expenditure. The
 * legacy `OPERATING_EXPENDITURE` kind is intentionally excluded — new templates
 * use `EXPENDITURE`.
 */
const TEMPLATE_BUDGET_CATEGORY_KINDS: EBudgetCategoryKind[] = [
  EBudgetCategoryKind.REVENUE,
  EBudgetCategoryKind.EXPENDITURE,
  EBudgetCategoryKind.CAPITAL_EXPENDITURE,
];

/**
 * Revenue visibility is configured per department/division. Departments and
 * divisions are separate tables with their own id sequences, so an entity is
 * addressed by type *and* id — an id alone would hide Revenue for the
 * same-numbered row of the other type. Subsidiaries are excluded: the Budget
 * element is not part of a Subsidiary OP Plan.
 */
const BUDGET_VISIBILITY_ENTITY_TYPES: EOperationPlanEntityType[] = [
  EOperationPlanEntityType.DEPARTMENT,
  EOperationPlanEntityType.DIVISION,
];

/**
 * Budget element blueprint, validated on the bulk `PUT /op-plan-templates/:id`
 * path. Structural shape only — cross-cutting rules (single budget per template,
 * exactly one Capital Expenditure category, uid uniqueness, publish-time
 * minimums) are enforced in the service. Categories are dynamic; all fields are
 * currency, so a blueprint field carries no value/type. Nesting is capped at
 * category → group → sub-group: `BudgetSubGroupDto` has no `groups`, so a deeper
 * level is rejected by the global `forbidNonWhitelisted` pipe.
 */

class BudgetVisibilityEntityDto {
  @ApiProperty({
    enum: BUDGET_VISIBILITY_ENTITY_TYPES,
    description: 'Organizational entity type the id belongs to.',
  })
  @IsIn(BUDGET_VISIBILITY_ENTITY_TYPES)
  type: EOperationPlanEntityType;

  @ApiProperty({ description: 'Department or division id.' })
  @IsInt()
  @Min(1)
  id: number;
}

class BudgetFieldDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ description: 'Currency field label.' })
  @IsString()
  label: string;

  @ApiProperty({ description: 'Position among siblings (0-based).' })
  @IsInt()
  @Min(0)
  order: number;
}

class BudgetSubGroupDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty({ description: 'Position among siblings (0-based).' })
  @IsInt()
  @Min(0)
  order: number;

  @ApiProperty({ type: [BudgetFieldDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetFieldDto)
  fields: BudgetFieldDto[];
}

class BudgetGroupDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty()
  @IsString()
  label: string;

  @ApiProperty({ description: 'Position among siblings (0-based).' })
  @IsInt()
  @Min(0)
  order: number;

  @ApiProperty({ type: [BudgetFieldDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetFieldDto)
  fields: BudgetFieldDto[];

  @ApiProperty({
    type: [BudgetSubGroupDto],
    description: 'Sub-groups (deepest level).',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetSubGroupDto)
  groups: BudgetSubGroupDto[];
}

class BudgetCategoryDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({
    enum: TEMPLATE_BUDGET_CATEGORY_KINDS,
    description:
      'Category type: Revenue or Expenditure (many of each), plus one fixed ' +
      'Capital Expenditure.',
  })
  @IsIn(TEMPLATE_BUDGET_CATEGORY_KINDS)
  kind: EBudgetCategoryKind;

  @ApiProperty({ description: 'Category label (user-editable / renamable).' })
  @IsString()
  label: string;

  @ApiProperty({ description: 'Position among categories (0-based).' })
  @IsInt()
  @Min(0)
  order: number;

  @ApiProperty({ type: [BudgetFieldDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetFieldDto)
  fields: BudgetFieldDto[];

  @ApiProperty({ type: [BudgetGroupDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetGroupDto)
  groups: BudgetGroupDto[];

  @ApiPropertyOptional({
    type: [BudgetVisibilityEntityDto],
    description:
      'Revenue categories only — the departments/divisions this Revenue ' +
      'category (and the derived Net Income/Loss) is hidden for.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetVisibilityEntityDto)
  hiddenForEntities?: BudgetVisibilityEntityDto[];
}

export class BudgetItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  uid: string;

  @ApiProperty({ enum: [ETemplateItemType.BUDGET] })
  @IsIn([ETemplateItemType.BUDGET])
  type: ETemplateItemType.BUDGET;

  @ApiProperty({ description: 'Position within the section (1-based).' })
  @IsInt()
  @Min(1)
  order: number;

  @ApiPropertyOptional({ description: 'Optional element label.' })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiProperty({
    enum: [true],
    description: 'Always true — the Budget element cannot be optional.',
  })
  @Equals(true)
  required: true;

  @ApiProperty({
    required: false,
    description:
      'Must not be true — the Budget element is incompatible with ' +
      'Subsidiary OP Plans (rejected at save time).',
  })
  @IsOptional()
  @IsBoolean()
  visibleForSubsidiary?: boolean;

  @ApiProperty({
    type: [BudgetCategoryDto],
    description:
      'Dynamic categories (Revenue/Expenditure, many of each) plus exactly one ' +
      'fixed Capital Expenditure category. The single-Capital rule is enforced ' +
      'in the service.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BudgetCategoryDto)
  categories: BudgetCategoryDto[];
}
