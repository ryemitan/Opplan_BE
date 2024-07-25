import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { EOperationPlanEntityType } from '@common/enums/operation-plan.enum';

@Schema({ collection: 'OperationPlan', timestamps: true })
export class OperationPlan extends Document {
  @Prop({ required: true })
  entityType: EOperationPlanEntityType;

  @Prop({ required: true })
  entityId: number;

  @Prop({ required: true })
  year: number;

  @Prop({ required: false })
  subsection: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: false })
  image: string;

  @Prop({ required: true })
  opPlanHTML: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationPlanSchema = SchemaFactory.createForClass(OperationPlan);
