import { Document } from 'mongoose';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'data_change_request', timestamps: true })
export class DataChangeRequest extends Document {
  @Prop({ required: true, unique: true })
  key: string;
}

export const DataChangeRequestSchema =
  SchemaFactory.createForClass(DataChangeRequest);
