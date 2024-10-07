import { Prop, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export class AssessmentLevel {
  @Prop({ type: Types.Array<number>, required: true })
  id: number[];

  @Prop({ required: false })
  title?: string;
}

export const AssessmentLevelSchema =
  SchemaFactory.createForClass(AssessmentLevel);
