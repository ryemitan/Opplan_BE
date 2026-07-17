import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  BudgetField,
  BudgetFieldSchema,
} from '@common/database/schemas/budget-field.schema';

/**
 * A group (or sub-group) inside a budget category — display structure only,
 * carries no financial role. May hold leaf `fields` and/or nested sub-`groups`.
 * See `modules/operation-plan/interfaces/budget-tree.interface.ts` (IBudgetGroup).
 *
 * The `groups` recursion is wired after class creation (a schema cannot
 * reference itself during decoration); see below.
 */
@Schema({ _id: false })
export class BudgetGroup {
  /** Stable identity. */
  @Prop({ type: String, required: true })
  uid: string;

  /** Display label (e.g. "Salaries & Other Personal Expenses"). */
  @Prop({ type: String, required: true })
  label: string;

  /** Explicit render position among sibling groups; contiguous from 0. */
  @Prop({ type: Number, required: true })
  order: number;

  /** Direct leaf line items in this group. */
  @Prop({ type: [BudgetFieldSchema], required: true, default: [] })
  fields: BudgetField[];

  /**
   * Optional nested sub-groups. Declared here for typing only — the actual
   * recursive schema path is added below (a schema cannot reference itself
   * during class decoration).
   */
  groups?: BudgetGroup[];
}

export const BudgetGroupSchema = SchemaFactory.createForClass(BudgetGroup);

// Wire the self-referencing `groups` path now that BudgetGroupSchema exists.
// Optional (no default) so a leaf group serializes without an empty array.
BudgetGroupSchema.add({
  groups: { type: [BudgetGroupSchema], required: false, default: undefined },
});
