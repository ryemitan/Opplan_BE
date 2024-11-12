import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ManpowerUnit {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  label: string;
}

export const ManpowerUnitSchema = SchemaFactory.createForClass(ManpowerUnit);
