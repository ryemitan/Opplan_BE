import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { MeasureTargetType } from '@common/database/schemas/measure-target-type.schema';

@Schema({ _id: false })
export class Measure {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  measureName: string;

  @Prop({ type: MeasureTargetType, required: true })
  targetType: MeasureTargetType;

  @Prop({ required: false })
  measureTarget?: number | string;
}

export const MeasureSchema = SchemaFactory.createForClass(Measure);
