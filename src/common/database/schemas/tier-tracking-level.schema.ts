import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class TierTrackingLevel {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  title: string;
}

export const TierTrackingLevelSchema =
  SchemaFactory.createForClass(TierTrackingLevel);
