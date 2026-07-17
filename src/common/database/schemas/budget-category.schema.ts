import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EBudgetCategoryKind } from '@common/enums/budget-category-kind.enum';
import {
  BudgetField,
  BudgetFieldSchema,
} from '@common/database/schemas/budget-field.schema';
import {
  BudgetGroup,
  BudgetGroupSchema,
} from '@common/database/schemas/budget-group.schema';

/**
 * A fixed top-level budget category (Revenue / Operating Expenditure / Capital
 * Expenditure). Its `kind` is the only marker the backend reads; its `label` is
 * fixed by the AC. Fields may sit directly on the category and/or inside groups.
 * See `modules/operation-plan/interfaces/budget-tree.interface.ts` (IBudgetCategory).
 *
 * The three categories are fixed-order, so there is no `order` field here
 * (unlike groups/fields, which are reorderable).
 */
@Schema({ _id: false })
export class BudgetCategory {
  /** Stable identity. */
  @Prop({ type: String, required: true })
  uid: string;

  /** Fixed semantic role — drives every backend computation. */
  @Prop({ type: String, enum: EBudgetCategoryKind, required: true })
  kind: EBudgetCategoryKind;

  /** Display label. Fixed for Capital; editable for the others (renamable). */
  @Prop({ type: String, required: true })
  label: string;

  /**
   * Render position among sibling categories (categories are reorderable, except
   * the fixed Capital Expenditure). Optional/null for legacy data created before
   * categories became reorderable; backfilled by the relabel DCR.
   */
  @Prop({ type: Number, required: false, default: null })
  order?: number | null;

  /** Leaf line items placed directly on the category, outside any group. */
  @Prop({ type: [BudgetFieldSchema], required: true, default: [] })
  fields: BudgetField[];

  /** Groups within the category (each may nest sub-groups). */
  @Prop({ type: [BudgetGroupSchema], required: true, default: [] })
  groups: BudgetGroup[];
}

export const BudgetCategorySchema =
  SchemaFactory.createForClass(BudgetCategory);
