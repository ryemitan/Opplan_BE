import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class MeasureTargetType {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  dataType: string;
}

export const MeasureTargetTypeSchema =
  SchemaFactory.createForClass(MeasureTargetType);
