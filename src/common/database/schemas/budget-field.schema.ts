import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * A single leaf line item in the budget tree — always a currency input.
 * See `modules/operation-plan/interfaces/budget-tree.interface.ts` (IBudgetField).
 */
@Schema({ _id: false })
export class BudgetField {
  /** Stable identity; used for cross-references and idempotent uid backfill. */
  @Prop({ type: String, required: true })
  uid: string;

  /** Display label (e.g. "Interest Income", "Basic Salaries"). */
  @Prop({ type: String, required: true })
  label: string;

  /** Explicit render position among sibling fields; contiguous from 0. */
  @Prop({ type: Number, required: true })
  order: number;

  /** Entered amount in the plan's currency; `null` when not yet provided. */
  @Prop({ type: Number, required: false, default: null })
  value: number | null;
}

export const BudgetFieldSchema = SchemaFactory.createForClass(BudgetField);
