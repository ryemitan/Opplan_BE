import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  BudgetRevenue,
  BudgetRevenueSchema,
} from '@common/database/schemas/budget-revenue.schema';
import {
  BudgetExpenditure,
  BudgetExpenditureSchema,
} from '@common/database/schemas/budget-expenditure.schema';

@Schema({ _id: false })
export class BudgetData {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: BudgetRevenueSchema,
  })
  revenue?: BudgetRevenue;

  @Prop({
    required: false,
    type: BudgetExpenditureSchema,
  })
  expenditure?: BudgetExpenditure;
}

export const BudgetDataSchema = SchemaFactory.createForClass(BudgetData);
