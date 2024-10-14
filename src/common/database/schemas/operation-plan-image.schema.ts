import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'OperationPlanImage', timestamps: true })
export class OperationPlanImage extends Document {
  @Prop({ required: true })
  operationPlanId: string;

  @Prop({ required: true })
  url: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const OperationPlanImageSchema =
  SchemaFactory.createForClass(OperationPlanImage);
