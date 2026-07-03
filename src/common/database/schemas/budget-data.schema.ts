import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  BudgetCategory,
  BudgetCategorySchema,
} from '@common/database/schemas/budget-category.schema';

/**
 * The generalized budget payload stored on a plan section (`Section.budgetData`).
 * A recursive tree of three fixed categories (Revenue / Operating / Capital),
 * each holding groups → sub-groups → currency fields. Replaces the former
 * fixed-shape `revenue {…}` + `expenditure {…}`.
 *
 * See `modules/operation-plan/interfaces/budget-tree.interface.ts` (IBudgetTree).
 *
 * Invariants (enforced by validation, not the schema): `categories` holds at
 * most one of each kind, in the fixed order Revenue → Operating → Capital;
 * Revenue may be absent when hidden for the plan's entity; Net Income/Loss and
 * all sub-totals are derived, never stored here.
 */
@Schema({ _id: false })
export class BudgetData {
  /** Stable identity of the budget block itself. */
  @Prop({ type: String, required: false })
  uid?: string;

  /** The fixed categories present on this plan (Revenue optional per visibility). */
  @Prop({ type: [BudgetCategorySchema], required: true, default: [] })
  categories: BudgetCategory[];
}

export const BudgetDataSchema = SchemaFactory.createForClass(BudgetData);
