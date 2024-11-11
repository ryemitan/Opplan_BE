import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ManpowerJobTitle {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  fullName: string;

  @Prop({ required: true })
  shortName: string;

  @Prop({ required: true })
  label: boolean;
}

export const ManpowerJobTitleSchema =
  SchemaFactory.createForClass(ManpowerJobTitle);
