import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class BudgetRevenue {
  @Prop({ required: false, type: String })
  uid?: string;

  @Prop({
    required: false,
    type: Number,
  })
  interest?: number;

  @Prop({
    required: false,
    type: Number,
  })
  fees?: number;

  @Prop({
    required: false,
    type: Number,
  })
  other?: number;
}

export const BudgetRevenueSchema = SchemaFactory.createForClass(BudgetRevenue);
